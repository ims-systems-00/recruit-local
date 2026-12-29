import type Stripe from "stripe";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Obj = Record<string, any>;

const clone = <T>(value: T): T => structuredClone(value);

const list = <T>(items: T[]) =>
  Object.assign(Promise.resolve({ object: "list", data: items, has_more: false }), {
    autoPagingToArray: async () => items,
  });

const missing = (id: string) =>
  Object.assign(new Error(`No such object: '${id}'`), { code: "resource_missing", statusCode: 404 });

// real Stripe refuses this pair
const rejectAnchoredProrationDate = (params: Obj = {}) => {
  if (params.billing_cycle_anchor?.type === "now" && params.proration_date !== undefined) {
    throw Object.assign(new Error("You cannot specify `proration_date` when `billing_cycle_anchor=now`"), {
      statusCode: 400,
    });
  }
};

/** In-memory stand-in for the parts of the Stripe API we call. Every call is logged in `calls`. */
export class FakeStripe {
  calls: string[] = [];
  taxStatus: "active" | "pending" = "pending";
  productStore = new Map<string, Obj>();
  priceStore = new Map<string, Obj>();
  taxRateStore: Obj[] = [];
  portalStore: Obj[] = [];
  private seq = 0;

  private nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}_${this.seq}`;
  }

  private moveLookupKey(key: string | undefined | null, transfer: boolean | undefined, ownerId: string) {
    if (!key) return;
    for (const price of this.priceStore.values()) {
      if (price.id === ownerId || price.lookup_key !== key) continue;
      if (!transfer) throw new Error(`Lookup key ${key} is already used by ${price.id}`);
      price.lookup_key = null;
    }
  }

  get mutations() {
    return this.calls.filter((call) => /\.(create|update)$/.test(call));
  }

  asStripe() {
    return this as unknown as Stripe;
  }

  products = {
    retrieve: async (id: string) => {
      this.calls.push("products.retrieve");
      const product = this.productStore.get(id);
      if (!product) throw missing(id);
      return clone(product);
    },
    create: async (params: Obj) => {
      this.calls.push("products.create");
      const product = {
        object: "product",
        active: true,
        description: null,
        tax_code: null,
        metadata: {},
        ...clone(params),
        id: params.id ?? this.nextId("prod"),
      };
      this.productStore.set(product.id, product);
      return clone(product);
    },
    update: async (id: string, params: Obj) => {
      this.calls.push("products.update");
      const product = this.productStore.get(id);
      if (!product) throw missing(id);
      Object.assign(product, clone(params));
      return clone(product);
    },
  };

  prices = {
    retrieve: async (id: string) => {
      this.calls.push("prices.retrieve");
      const price = this.priceStore.get(id);
      if (!price) throw missing(id);
      return clone(price);
    },
    list: (params: Obj = {}) => {
      this.calls.push("prices.list");
      const items = [...this.priceStore.values()].filter((p) => !params.product || p.product === params.product);
      return list(items.map(clone));
    },
    create: async ({ transfer_lookup_key, ...params }: Obj) => {
      this.calls.push("prices.create");
      const id = this.nextId("price");
      this.moveLookupKey(params.lookup_key, transfer_lookup_key, id);
      const price = {
        id,
        object: "price",
        active: true,
        product: params.product,
        currency: params.currency,
        unit_amount: params.unit_amount,
        tax_behavior: params.tax_behavior ?? "unspecified",
        recurring: params.recurring ? { interval: params.recurring.interval } : null,
        lookup_key: params.lookup_key ?? null,
        metadata: clone(params.metadata ?? {}),
      };
      this.priceStore.set(id, price);
      return clone(price);
    },
    update: async (id: string, { transfer_lookup_key, ...params }: Obj) => {
      this.calls.push("prices.update");
      const price = this.priceStore.get(id);
      if (!price) throw missing(id);
      if (params.lookup_key !== undefined) this.moveLookupKey(params.lookup_key, transfer_lookup_key, id);
      Object.assign(price, params);
      return clone(price);
    },
  };

  taxRates = {
    list: (params: Obj = {}) => {
      this.calls.push("taxRates.list");
      return list(
        this.taxRateStore.filter((r) => params.active === undefined || r.active === params.active).map(clone)
      );
    },
    create: async (params: Obj) => {
      this.calls.push("taxRates.create");
      const rate = { id: this.nextId("txr"), object: "tax_rate", active: true, metadata: {}, ...clone(params) };
      this.taxRateStore.push(rate);
      return clone(rate);
    },
  };

  customerStore = new Map<string, Obj>();
  private idempotent = new Map<string, Obj>();

  customers = {
    create: async (params: Obj, options: Obj = {}) => {
      this.calls.push("customers.create");
      const key = options.idempotencyKey;
      if (key && this.idempotent.has(key)) return clone(this.idempotent.get(key)!);
      const customer = { id: this.nextId("cus"), object: "customer", metadata: {}, ...clone(params) };
      this.customerStore.set(customer.id, customer);
      if (key) this.idempotent.set(key, customer);
      return clone(customer);
    },
  };

  checkoutSessionStore = new Map<string, Obj>();

  checkout = {
    sessions: {
      create: async (params: Obj) => {
        this.calls.push("checkout.sessions.create");
        const id = this.nextId("cs_test");
        const session = {
          id,
          object: "checkout.session",
          status: "open",
          url: `https://checkout.test/${id}`,
          ...clone(params),
        };
        this.checkoutSessionStore.set(id, session);
        return clone(session);
      },
      expire: async (id: string) => {
        this.calls.push("checkout.sessions.expire");
        const session = this.checkoutSessionStore.get(id);
        if (!session) throw missing(id);
        if (session.status !== "open") {
          throw Object.assign(new Error(`Session ${id} is ${session.status}`), { code: "checkout_session_not_open" });
        }
        session.status = "expired";
        return clone(session);
      },
    },
  };

  subscriptionStore = new Map<string, Obj>();
  scheduleStore = new Map<string, Obj>();
  /** Stripe's clock for plan changes. */
  now = new Date();
  /** Makes the next plan-change payment fail, leaving a pending update. */
  declineNextPayment = false;
  updateParams: Obj[] = [];
  scheduleUpdateParams: Obj[] = [];
  previewParams: Obj | null = null;
  previewInvoice: Obj = {
    subtotal: 0,
    total_excluding_tax: 0,
    total_taxes: [],
    total: 0,
    amount_due: 0,
    lines: { data: [] },
  };

  private unixNow() {
    return Math.floor(this.now.getTime() / 1000);
  }

  private yearAfter(seconds: number) {
    const date = new Date(seconds * 1000);
    date.setUTCFullYear(date.getUTCFullYear() + 1);
    return Math.floor(date.getTime() / 1000);
  }

  subscriptions = {
    retrieve: async (id: string, params: Obj = {}) => {
      this.calls.push("subscriptions.retrieve");
      const subscription = this.subscriptionStore.get(id);
      if (!subscription) throw missing(id);
      const copy = clone(subscription);
      const expandSchedule = params.expand?.includes("schedule") && typeof copy.schedule === "string";
      if (expandSchedule && this.scheduleStore.has(copy.schedule)) {
        copy.schedule = clone(this.scheduleStore.get(copy.schedule)!);
      }
      return copy;
    },
    create: async (params: Obj) => {
      this.calls.push("subscriptions.create");
      const subscription = { id: this.nextId("sub"), object: "subscription", status: "active", ...clone(params) };
      this.subscriptionStore.set(subscription.id, subscription);
      return clone(subscription);
    },
    update: async (id: string, params: Obj) => {
      this.calls.push("subscriptions.update");
      const subscription = this.subscriptionStore.get(id);
      if (!subscription) throw missing(id);
      const cancelling = "cancel_at" in params || "cancel_at_period_end" in params;
      if (cancelling && subscription.schedule) {
        throw new Error(`Subscription ${id} is managed by schedule ${subscription.schedule}; release it first.`);
      }
      rejectAnchoredProrationDate(params);
      this.updateParams.push(clone(params));
      const { cancel_at, items, billing_cycle_anchor, ...rest } = clone(params);
      delete rest.proration_behavior;
      delete rest.proration_date;
      delete rest.payment_behavior;
      if (cancel_at !== undefined) {
        subscription.cancel_at = cancel_at === "" ? null : cancel_at;
        subscription.cancel_at_period_end = false;
      }
      if (rest.cancel_at_period_end !== undefined) subscription.cancel_at = null;
      if (items && this.declineNextPayment) {
        this.declineNextPayment = false;
        subscription.pending_update = { subscription_items: items };
      } else if (items) {
        subscription.pending_update = null;
        for (const change of items) {
          let item = subscription.items.data.find((i: Obj) => i.id === change.id);
          if (!item) {
            const { current_period_start, current_period_end } = subscription.items.data[0];
            item = { id: this.nextId("si"), current_period_start, current_period_end };
            subscription.items.data.push(item);
          }
          if (change.price) item.price = { id: change.price };
          if (change.quantity !== undefined) item.quantity = change.quantity;
        }
        // the anchor moves every line, not just the changed ones
        if (billing_cycle_anchor?.type === "now") {
          for (const item of subscription.items.data) {
            item.current_period_start = this.unixNow();
            item.current_period_end = this.yearAfter(this.unixNow());
          }
        }
      }
      Object.assign(subscription, rest);
      return clone(subscription);
    },
  };

  subscriptionSchedules = {
    create: async ({ from_subscription }: Obj) => {
      this.calls.push("subscriptionSchedules.create");
      const subscription = this.subscriptionStore.get(from_subscription);
      if (!subscription) throw missing(from_subscription);
      const item = subscription.items.data[0];
      const schedule = {
        id: this.nextId("sub_sched"),
        object: "subscription_schedule",
        status: "active",
        subscription: subscription.id,
        end_behavior: "release",
        phases: [
          {
            start_date: item.current_period_start,
            end_date: item.current_period_end,
            items: subscription.items.data.map((line: Obj) => ({ price: line.price.id, quantity: line.quantity ?? 1 })),
          },
        ],
      };
      this.scheduleStore.set(schedule.id, schedule);
      subscription.schedule = schedule.id;
      return clone(schedule);
    },
    retrieve: async (id: string) => {
      this.calls.push("subscriptionSchedules.retrieve");
      const schedule = this.scheduleStore.get(id);
      if (!schedule) throw missing(id);
      return clone(schedule);
    },
    update: async (id: string, params: Obj) => {
      this.calls.push("subscriptionSchedules.update");
      const schedule = this.scheduleStore.get(id);
      if (!schedule) throw missing(id);
      this.scheduleUpdateParams.push(clone(params));
      if (params.end_behavior) schedule.end_behavior = params.end_behavior;
      if (params.phases) {
        let previousEnd = schedule.phases[0].start_date;
        schedule.phases = params.phases.map((phase: Obj) => {
          const start = phase.start_date ?? previousEnd;
          const end = phase.end_date ?? this.yearAfter(start);
          previousEnd = end;
          return { start_date: start, end_date: end, items: clone(phase.items) };
        });
      }
      return clone(schedule);
    },
    release: async (id: string) => {
      this.calls.push("subscriptionSchedules.release");
      for (const subscription of this.subscriptionStore.values()) {
        if (subscription.schedule === id) subscription.schedule = null;
      }
      const schedule = this.scheduleStore.get(id);
      if (schedule) schedule.status = "released";
      return { id, object: "subscription_schedule", status: "released" };
    },
  };

  invoiceStore = new Map<string, Obj>();
  chargeStore = new Map<string, Obj>();
  refundStore: Obj[] = [];

  invoices = {
    retrieve: async (id: string) => {
      this.calls.push("invoices.retrieve");
      const invoice = this.invoiceStore.get(id);
      if (!invoice) throw missing(id);
      return clone(invoice);
    },
    list: (params: Obj = {}) => {
      this.calls.push("invoices.list");
      const items = [...this.invoiceStore.values()].filter((i) => !params.customer || i.customer === params.customer);
      return list(items.map(clone));
    },
    createPreview: async (params: Obj) => {
      this.calls.push("invoices.createPreview");
      rejectAnchoredProrationDate(params.subscription_details);
      this.previewParams = clone(params);
      return clone(this.previewInvoice);
    },
  };

  charges = {
    retrieve: async (id: string) => {
      this.calls.push("charges.retrieve");
      const charge = this.chargeStore.get(id);
      if (!charge) throw missing(id);
      return clone(charge);
    },
  };

  paymentIntentStore = new Map<string, Obj>();

  paymentIntents = {
    retrieve: async (id: string, params: Obj = {}) => {
      this.calls.push("paymentIntents.retrieve");
      const intent = this.paymentIntentStore.get(id);
      if (!intent) throw missing(id);
      const result = clone(intent);
      if (params.expand?.includes("latest_charge") && typeof result.latest_charge === "string") {
        result.latest_charge = clone(this.chargeStore.get(result.latest_charge) ?? null);
      }
      return result;
    },
  };

  refunds = {
    list: (params: Obj = {}) => {
      this.calls.push("refunds.list");
      return list(this.refundStore.filter((r) => !params.charge || r.charge === params.charge).map(clone));
    },
  };

  tax = {
    settings: {
      retrieve: async () => {
        this.calls.push("tax.settings.retrieve");
        return { object: "tax.settings", status: this.taxStatus };
      },
    },
  };

  billingPortal = {
    configurations: {
      list: (params: Obj = {}) => {
        this.calls.push("billingPortal.configurations.list");
        return list(
          this.portalStore.filter((c) => params.active === undefined || c.active === params.active).map(clone)
        );
      },
      create: async (params: Obj) => {
        this.calls.push("billingPortal.configurations.create");
        const config = {
          id: this.nextId("bpc"),
          object: "billing_portal.configuration",
          active: true,
          ...clone(params),
        };
        this.portalStore.push(config);
        return clone(config);
      },
      update: async (id: string, params: Obj) => {
        this.calls.push("billingPortal.configurations.update");
        const config = this.portalStore.find((c) => c.id === id);
        if (!config) throw missing(id);
        Object.assign(config, clone(params));
        return clone(config);
      },
    },
    sessions: {
      create: async (params: Obj) => {
        this.calls.push("billingPortal.sessions.create");
        const id = this.nextId("bps");
        return { id, object: "billing_portal.session", url: `https://billing.test/${id}`, ...clone(params) };
      },
    },
  };
}
