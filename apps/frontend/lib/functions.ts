import { ACCOUNT_TYPE_ENUMS } from '@rl/types';

export function isPrivateRecruiterRoute(pathname: string) {
  return (
    pathname.startsWith('/recruiter') &&
    !pathname.startsWith('/recruiter/onboarding')
  );
}

export function isPrivateCandidateRoute(pathname: string) {
  return (
    pathname.startsWith('/candidate') &&
    !pathname.startsWith('/candidate/onboarding')
  );
}

// same page in the other area where there is one, else that area's home
const toRecruiterPage = ([section, id, articleId]: string[]) => {
  if (section === 'job' && id) return `/recruiter/discover-jobs/${id}`;
  if (section === 'jobs') return '/recruiter/discover-jobs';
  if (section === 'news-feed') {
    return id === 'article' && articleId
      ? `/recruiter/news-feed/article/${articleId}`
      : '/recruiter/news-feed';
  }
  return '/recruiter/jobs';
};

const toCandidatePage = ([section, id, articleId]: string[]) => {
  if (section === 'discover-jobs') {
    return id ? `/candidate/job/${id}` : '/candidate/jobs';
  }
  if (section === 'news-feed') {
    return id === 'article' && articleId
      ? `/candidate/news-feed/article/${articleId}`
      : '/candidate/news-feed';
  }
  return '/candidate/jobs';
};

/** Where to send a user who opened the other account type's page, or null to let them through. */
export function crossRoleRedirect(
  pathname: string,
  accountType?: string,
): string | null {
  const segments = pathname.split('/').filter(Boolean).slice(1);

  // employers open applicants' profiles here
  if (
    accountType === ACCOUNT_TYPE_ENUMS.EMPLOYER &&
    isPrivateCandidateRoute(pathname) &&
    !pathname.startsWith('/candidate/profile')
  ) {
    return toRecruiterPage(segments);
  }

  if (
    accountType === ACCOUNT_TYPE_ENUMS.CANDIDATE &&
    isPrivateRecruiterRoute(pathname)
  ) {
    return toCandidatePage(segments);
  }

  return null;
}
