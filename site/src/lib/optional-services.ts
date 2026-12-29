import type { ConsentPurpose } from '@chirag127/oriz-consent';

export type OptionalRouteClass = 'public' | 'sensitive' | 'children';

const publicPaths: Readonly<Record<string, true>> = {
  '/': true, '/about/': true, '/contact/': true, '/help/': true, '/legal/': true,
  '/legal/about/': true, '/legal/privacy/': true, '/legal/cookies/': true,
  '/legal/terms/': true, '/legal/disclaimer/': true, '/legal/editorial/': true,
  '/legal/contact/': true, '/legal/grievance/': true, '/legal/affiliate/': true,
  '/privacy/': true, '/terms/': true, '/blog/': true, '/reviews/': true,
};

/** Public informational pages only; unknown and interactive surfaces fail closed. */
export function optionalRouteClass(pathname: string): OptionalRouteClass {
  let path: string;
  try {
    path = decodeURIComponent(pathname.split(/[?#]/, 1)[0]).toLowerCase();
  } catch {
    return 'sensitive';
  }
  const segments = path.split('/').filter(Boolean);
  if (segments.some((segment) => /^(children|kids|child|learn|play)$/.test(segment))) return 'children';
  if (segments.some((segment) => /^(notes|settings|data|account|auth|login|signin|signup|upload|uploads|financial-input|money|finance|financial|tools|apps)$/.test(segment))) return 'sensitive';
  const normalized = `/${segments.join('/')}${segments.length ? '/' : ''}`;
  return publicPaths[normalized] === true ? 'public' : 'sensitive';
}

export interface OptionalServiceEnvironment {
  PUBLIC_GA4_ID?: string;
  PUBLIC_CLARITY_ID?: string;
  PUBLIC_CLARITY_ELIGIBLE?: string;
}

/** Eligibility is an explicit operator decision, not an inferred audience age. */
export function optionalServices(environment: OptionalServiceEnvironment) {
  const ga4 = environment.PUBLIC_GA4_ID?.trim();
  const clarity = environment.PUBLIC_CLARITY_ID?.trim();
  const ga4Id = ga4 && /^G-[A-Z0-9]{4,32}$/.test(ga4) ? ga4 : undefined;
  const clarityEligible = environment.PUBLIC_CLARITY_ELIGIBLE === 'true';
  const clarityId = clarityEligible && clarity && /^[a-z0-9]{4,32}$/.test(clarity) ? clarity : undefined;
  const enabledPurposes: ConsentPurpose[] = [];
  if (ga4Id) enabledPurposes.push('analytics');
  if (clarityId) enabledPurposes.push('recording');
  return { ga4Id, clarityId, clarityEligible, enabledPurposes };
}

export const optionalServiceConfiguration = optionalServices({
  PUBLIC_GA4_ID: import.meta.env.PUBLIC_GA4_ID,
  PUBLIC_CLARITY_ID: import.meta.env.PUBLIC_CLARITY_ID,
  PUBLIC_CLARITY_ELIGIBLE: import.meta.env.PUBLIC_CLARITY_ELIGIBLE,
});
