'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/** Opens a buy dialog for links from elsewhere, then drops the param so a refresh doesn't reopen it. */
export default function BuyLinkOpener({
  param,
  onOpen,
}: {
  param: string;
  onOpen?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('buy') === param;

  useEffect(() => {
    if (!requested || !onOpen) return;
    onOpen();
    router.replace('/recruiter/upgrade-plan');
  }, [requested, onOpen, router]);

  return null;
}
