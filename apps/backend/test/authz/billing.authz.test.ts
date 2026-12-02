import { describe, expect, it } from "vitest";
import { AbilityAction, ACCOUNT_TYPE_ENUMS, ISession, USER_ROLE_ENUMS } from "@rl/types";
import { BillingAbilityBuilder, BillingAuthZEntity, FeatureAbilityBuilder, FeatureAuthZEntity } from "@rl/authz";

const OWN_TENANT = "64b000000000000000000001";
const OTHER_TENANT = "64b000000000000000000002";

const session = (type: ACCOUNT_TYPE_ENUMS, role: USER_ROLE_ENUMS | null, tenantId?: string): ISession => ({
  user: { _id: "64a000000000000000000001", type, role: role ?? undefined },
  tenantId,
});

const billingAbility = (s: ISession) => new BillingAbilityBuilder(s).getAbility();
const own = new BillingAuthZEntity({ tenantId: OWN_TENANT });
const other = new BillingAuthZEntity({ tenantId: OTHER_TENANT });
const WRITE_ACTIONS = [AbilityAction.Create, AbilityAction.Update, AbilityAction.Delete];

describe("BillingAbilityBuilder", () => {
  it("lets the tenant admin read and manage their own tenant's billing", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN, OWN_TENANT));
    expect(ability.can(AbilityAction.Read, own)).toBe(true);
    WRITE_ACTIONS.forEach((action) => expect(ability.can(action, own)).toBe(true));
  });

  it("gives the tenant admin nothing on another tenant", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN, OWN_TENANT));
    expect(ability.can(AbilityAction.Read, other)).toBe(false);
    WRITE_ACTIONS.forEach((action) => expect(ability.can(action, other)).toBe(false));
  });

  it("lets a tenant member read but not pay or change the plan", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.MEMBER, OWN_TENANT));
    expect(ability.can(AbilityAction.Read, own)).toBe(true);
    expect(ability.can(AbilityAction.Read, other)).toBe(false);
    WRITE_ACTIONS.forEach((action) => expect(ability.can(action, own)).toBe(false));
  });

  it("gives an employer without a tenant nothing", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN));
    expect(ability.can(AbilityAction.Read, BillingAuthZEntity)).toBe(false);
    expect(ability.can(AbilityAction.Create, BillingAuthZEntity)).toBe(false);
  });

  it("gives candidates no payment path at all", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.CANDIDATE, null));
    expect(ability.rules).toHaveLength(0);
    [AbilityAction.Read, AbilityAction.Manage, ...WRITE_ACTIONS].forEach((action) => {
      expect(ability.can(action, BillingAuthZEntity)).toBe(false);
      expect(ability.can(action, own)).toBe(false);
    });
  });

  it("lets platform admins read any tenant's billing but not change it", () => {
    const ability = billingAbility(session(ACCOUNT_TYPE_ENUMS.PLATFORM_ADMIN, null));
    expect(ability.can(AbilityAction.Read, own)).toBe(true);
    expect(ability.can(AbilityAction.Read, other)).toBe(true);
    WRITE_ACTIONS.forEach((action) => expect(ability.can(action, own)).toBe(false));
  });
});

describe("FeatureAbilityBuilder", () => {
  const feature = new FeatureAuthZEntity({ key: "careers_page" });

  it("lets platform admins manage the feature registry", () => {
    const ability = new FeatureAbilityBuilder(session(ACCOUNT_TYPE_ENUMS.PLATFORM_ADMIN, null)).getAbility();
    expect(ability.can(AbilityAction.Update, feature)).toBe(true);
  });

  it.each([
    ["tenant admin", session(ACCOUNT_TYPE_ENUMS.EMPLOYER, USER_ROLE_ENUMS.ADMIN, OWN_TENANT)],
    ["candidate", session(ACCOUNT_TYPE_ENUMS.CANDIDATE, null)],
  ])("does not let a %s change features", (_label, s) => {
    const ability = new FeatureAbilityBuilder(s).getAbility();
    expect(ability.can(AbilityAction.Update, feature)).toBe(false);
  });
});
