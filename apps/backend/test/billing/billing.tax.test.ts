import { afterEach, describe, expect, it } from "vitest";
import { calculateTax } from "../../src/v1/modules/billing/billing.tax";
import { getTaxMode, getTaxRate, TAX_MODE } from "../../src/v1/modules/billing/billing.config";

describe("calculateTax", () => {
  it.each([
    ["single advert", 4900, 980, 5880],
    ["Bronze annual", 118800, 23760, 142560],
    ["Silver annual", 238800, 47760, 286560],
    ["Gold annual", 598800, 119760, 718560],
  ])("%s at 20%% VAT", (_label, net, tax, gross) => {
    expect(calculateTax(net)).toEqual({ netAmount: net, taxAmount: tax, grossAmount: gross, taxPercentage: 20 });
  });

  it("rounds to the nearest penny", () => {
    expect(calculateTax(1).taxAmount).toBe(0); // 0.2p
    expect(calculateTax(3).taxAmount).toBe(1); // 0.6p
    expect(calculateTax(5).taxAmount).toBe(1); // 1.0p
  });

  it("handles fractional rates without float drift", () => {
    expect(calculateTax(1000, 17.5)).toMatchObject({ taxAmount: 175, grossAmount: 1175 });
  });

  it("charges no tax on zero", () => {
    expect(calculateTax(0)).toMatchObject({ taxAmount: 0, grossAmount: 0 });
  });

  it.each([-1, 10.5, NaN])("rejects %s pence", (net) => {
    expect(() => calculateTax(net)).toThrow(/whole, non-negative/);
  });
});

describe("tax config", () => {
  const saved = { mode: process.env.STRIPE_TAX_MODE, country: process.env.BILLING_TAX_COUNTRY };

  afterEach(() => {
    process.env.STRIPE_TAX_MODE = saved.mode;
    process.env.BILLING_TAX_COUNTRY = saved.country;
    if (saved.mode === undefined) delete process.env.STRIPE_TAX_MODE;
    if (saved.country === undefined) delete process.env.BILLING_TAX_COUNTRY;
  });

  it("defaults to auto mode and UK VAT", () => {
    delete process.env.STRIPE_TAX_MODE;
    delete process.env.BILLING_TAX_COUNTRY;
    expect(getTaxMode()).toBe(TAX_MODE.AUTO);
    expect(getTaxRate()).toMatchObject({ displayName: "VAT", percentage: 20 });
  });

  it("rejects an unknown tax mode", () => {
    process.env.STRIPE_TAX_MODE = "magic";
    expect(() => getTaxMode()).toThrow(/STRIPE_TAX_MODE must be one of/);
  });

  it("rejects a country with no configured rate", () => {
    process.env.BILLING_TAX_COUNTRY = "fr";
    expect(() => getTaxRate()).toThrow(/No tax rate configured for country "FR"/);
  });
});
