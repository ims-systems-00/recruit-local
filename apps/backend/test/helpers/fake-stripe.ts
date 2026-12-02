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

  subscriptions = {
    retrieve: async (id: string) => {
      this.calls.push("subscriptions.retrieve");
      const subscription = this.subscriptionStore.get(id);
      if (!subscription) throw missing(id);
      return clone(subscription);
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
      const { cancel_at, ...rest } = clone(params);
      if (cancel_at !== undefined) {
        subscription.cancel_at = cancel_at === "" ? null : cancel_at;
        subscription.cancel_at_period_end = false;
      }
      if (rest.cancel_at_period_end !== undefined) subscription.cancel_at = null;
      Object.assign(subscription, rest);
      return clone(subscription);
    },
  };

  subscriptionSchedules = {
    release: async (id: string) => {
      this.calls.push("subscriptionSchedules.release");
      for (const subscription of this.subscriptionStore.values()) {
        if (subscription.schedule === id) subscription.schedule = null;
      }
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
  };

  charges = {
    retrieve: async (id: string) => {
      this.calls.push("charges.retrieve");
      const charge = this.chargeStore.get(id);
      if (!charge) throw missing(id);
      return clone(charge);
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
