'use client';
import {
  AnyAbility,
  buildMongoQueryMatcher,
  PureAbility,
  fieldPatternMatcher,
} from '@casl/ability';
import { useCallback } from 'react';
import { AbilityContext, ability } from './ability-context';
import {
  ApplicationAbilityBuilder,
  BillingAbilityBuilder,
  JobAbilityBuilder,
  TenantAbilityBuilder,
  UserAbilityBuilder,
} from '@rl/authz';
import { useSession } from 'next-auth/react';

export const AbilityProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { data: session } = useSession();

  const buildAbility = useCallback((): AnyAbility => {
    if (!session) return ability.build();

    const tenantAbility = new TenantAbilityBuilder({ user: session?.user });
    const userAbility = new UserAbilityBuilder({ user: session?.user });
    const jobAbility = new JobAbilityBuilder({ user: session?.user });
    const billingAbility = new BillingAbilityBuilder({
      user: session.user,
      tenantId: session.user.tenantId,
    });
    const applicationAbility = new ApplicationAbilityBuilder({
      user: session.user,
      tenantId: session.user.tenantId,
      jobProfileId: session.user.jobProfileId,
    });

    const appRules = [
      ...tenantAbility.getAbility().rules,
      ...userAbility.getAbility().rules,
      ...jobAbility.getAbility().rules,
      ...billingAbility.getAbility().rules,
      ...applicationAbility.getAbility().rules,
    ];
    const appAbilities = new PureAbility(appRules as any, {
      conditionsMatcher: buildMongoQueryMatcher(),
      fieldMatcher: fieldPatternMatcher,
    });
    return appAbilities;
  }, [session]);
  return (
    <AbilityContext.Provider value={buildAbility()}>
      {children}
    </AbilityContext.Provider>
  );
};
