import {
  APPLICATION_ASSESSMENT_STATUS_ENUMS,
  APPLICATION_MATCH_PART_ENUMS,
  MATCH_SCORE_SCALE,
} from '@rl/types';
import { Application, ApplicationListFilters } from './application.type';

const NOT_ASSESSED_REASONS: Record<APPLICATION_ASSESSMENT_STATUS_ENUMS, string> =
  {
    [APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED]:
      'Your monthly AI assessment limit was reached when this application came in.',
  };

/** Why the application has no AI assessment, or null when it has one or is still being scored. */
export const notAssessedReason = (
  application?: Pick<Application, 'assessmentStatus'> | null,
): string | null =>
  application?.assessmentStatus
    ? NOT_ASSESSED_REASONS[application.assessmentStatus]
    : null;

/** List filter for every application that was skipped, whatever the reason. */
export const NOT_ASSESSED_FILTER: ApplicationListFilters['assessmentStatus'] = {
  in: Object.values(APPLICATION_ASSESSMENT_STATUS_ENUMS),
};

type MatchFields = Pick<Application, 'matchScore' | 'matchBreakdown'>;

/** A score out of `MATCH_SCORE_SCALE` as a whole percentage; none stays null. */
export const toMatchPercent = (
  score: number | null | undefined,
): number | null =>
  score == null ? null : Math.round((score / MATCH_SCORE_SCALE) * 100);

/**
 * The overall match as a percentage, or null until the ranking queue has scored
 * the application. Every application starts at a `matchScore` of 0, so it is
 * `matchBreakdown`, written alongside the real score, that marks one as scored.
 */
export const overallMatchPercent = (
  application?: MatchFields | null,
): number | null =>
  application?.matchBreakdown ? toMatchPercent(application.matchScore) : null;

/**
 * One part's match as a percentage, or null when the application is not scored
 * yet or the job gave that part nothing to compare.
 */
export const partMatchPercent = (
  application: MatchFields | null | undefined,
  key: APPLICATION_MATCH_PART_ENUMS,
): number | null =>
  toMatchPercent(
    application?.matchBreakdown?.find((part) => part.key === key)?.score,
  );

/** A match percentage for display: "84%", or "—" when there is none. */
export const formatMatchPercent = (percent: number | null): string =>
  percent == null ? '—' : `${percent}%`;
