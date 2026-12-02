import { AbilityAction, ISession } from "@rl/types";
import { BillingAbilityBuilder, BillingAuthZEntity } from "@rl/authz";
import { ForbiddenException } from "../../../common/helper/errors/api-error";

/** Returns the session's tenant id when the user may do `action` on its billing, else throws 403. */
export const requireBillingTenant = (session: ISession, action = AbilityAction.Manage): string => {
  const { tenantId } = session;
  const ability = new BillingAbilityBuilder(session).getAbility();

  if (!tenantId || !ability.can(action, new BillingAuthZEntity({ tenantId }))) {
    throw new ForbiddenException(
      action === AbilityAction.Read
        ? "You don't have access to this organisation's billing."
        : "Only the organisation admin can manage billing."
    );
  }
  return tenantId;
};

// TODO(TBD-19): decide how employer verification works; every tenant passes until then
export const isBillingVerified = async (_tenantId: string) => true;
