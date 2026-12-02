import {
  AbilityBuilder,
  AbilityClass,
  AbilityTuple,
  AnyAbility,
  PureAbility,
  buildMongoQueryMatcher,
  MongoQuery,
  fieldPatternMatcher,
} from '@casl/ability';
import { dropUnscopedRules } from './scoped-rules';
import {
  ACCOUNT_TYPE_ENUMS,
  USER_ROLE_ENUMS,
  ISession,
  IAbilityBuilder,
  AbilityAction,
} from '@rl/types';

export class BillingAuthZEntity {
  public readonly tenantId: string | null;

  constructor({ tenantId }: { tenantId?: unknown } = {}) {
    this.tenantId = tenantId ? String(tenantId) : null;
  }
}

type ClaimAbility = PureAbility<
  AbilityTuple,
  MongoQuery<typeof BillingAuthZEntity>
>;
const ClaimAbility = PureAbility as AbilityClass<ClaimAbility>;

/**
 * Read = see the tenant's plan, subscription and invoices.
 * Manage = check out, change or cancel a plan, open the billing portal.
 * Only the tenant admin can manage. Candidates get no rules at all.
 */
export class BillingAbilityBuilder implements IAbilityBuilder {
  private abilityBuilder: AbilityBuilder<ClaimAbility>;
  private session: ISession;

  constructor(session: ISession) {
    this.abilityBuilder = new AbilityBuilder(ClaimAbility);
    this.session = session;
  }

  getAbility(): AnyAbility {
    const builder = this.abilityBuilder;
    const { user, tenantId } = this.session;

    if (user.type === ACCOUNT_TYPE_ENUMS.PLATFORM_ADMIN) {
      builder.can(AbilityAction.Read, BillingAuthZEntity);
    }

    if (user.type === ACCOUNT_TYPE_ENUMS.EMPLOYER) {
      if (user.role === USER_ROLE_ENUMS.ADMIN) {
        builder.can(AbilityAction.Manage, BillingAuthZEntity, { tenantId });
      } else {
        builder.can(AbilityAction.Read, BillingAuthZEntity, { tenantId });
      }
    }

    return dropUnscopedRules(builder).build({
      conditionsMatcher: buildMongoQueryMatcher(),
      fieldMatcher: fieldPatternMatcher,
    });
  }
}
