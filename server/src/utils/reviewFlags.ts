import { env } from '../config/env.js';
import type { CheckinReviewStatus, OverallFeeling } from '../types/database.types.js';

export type ReviewFlagCode =
  | 'ELEVATED_PAIN'
  | 'CONCERNING_WOUND_OBSERVATION'
  | 'STRUGGLING_FEELING';

export interface ReviewFlagReason {
  code: ReviewFlagCode;
  label: string;
  detail: string;
}

export interface CheckInReviewFlag {
  flagged: boolean;
  reasons: ReviewFlagReason[];
  evaluatedPainThreshold: number;
  classification: 'administrative_triage_support';
  note: string;
}

export interface ReviewFlagInput {
  painScore: number;
  woundObservations: string[];
  overallFeeling: OverallFeeling;
}

export interface ReviewFlagOptions {
  elevatedPainThreshold?: number;
}

export const REVIEW_FLAG_DISCLAIMER =
  'Administrative triage flag only to help clinicians prioritize review. This is not a diagnosis, clinical recommendation, or substitute for professional medical care or emergency services.';

/**
 * Transparent list of normalized terms treated as potentially concerning wound observations.
 * Values explicitly prefixed with common negations (e.g., "no redness", "no drainage")
 * or listed as benign ("none", "clean", "dry") are excluded to reduce false positives.
 *
 * LIMITATION: Keyword matching cannot capture clinical context, severity, or synonyms.
 * All observations remain visible to assigned clinicians regardless of flag status.
 */
export const CONCERNING_WOUND_TERMS: readonly string[] = [
  'spreading redness',
  'redness',
  'foul smell',
  'bad smell',
  'odor',
  'odour',
  'pus',
  'purulent',
  'discharge',
  'drainage',
  'oozing',
  'leaking',
  'bleeding',
  'swelling',
  'swollen',
  'warmth',
  'warm',
  'hot',
  'opening',
  'opened',
  'separated',
  'dehiscence',
  'gaping',
  'infection',
  'infected',
  'fever',
  'worsening',
  'blister',
  'rash',
];

const BENIGN_WHOLE_VALUES = new Set([
  'none',
  'none observed',
  'no concern',
  'no concerns',
  'no issues',
  'no issue',
  'normal',
  'clean',
  'dry',
  'clean and dry',
  'intact',
  'healing well',
  'looks good',
  'closed',
  'na',
  'n/a',
]);

function normalizeObservation(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isNegated(normalized: string, term: string): boolean {
  const escaped = escapeRegExp(term);
  const negationPattern = new RegExp(`\\b(?:no|not|without|absent|denies|zero)\\s+${escaped}\\b`);
  return negationPattern.test(normalized);
}

/**
 * Returns the original observation strings matching transparent concerning-term rules.
 */
export function findConcerningWoundObservations(observations: readonly string[]): string[] {
  const matched: string[] = [];

  for (const raw of observations) {
    const normalized = normalizeObservation(raw);
    if (!normalized || BENIGN_WHOLE_VALUES.has(normalized)) {
      continue;
    }

    const hasConcern = CONCERNING_WOUND_TERMS.some((term) => {
      const termPattern = new RegExp(`\\b${escapeRegExp(term)}\\b`);
      return termPattern.test(normalized) && !isNegated(normalized, term);
    });

    if (hasConcern) {
      matched.push(raw.trim());
    }
  }

  return matched;
}

/**
 * Deterministic, transparent triage-flag evaluation for a daily check-in.
 *
 * IMPORTANT:
 * - Administrative triage support ONLY — NOT diagnosis or treatment guidance.
 * - Never prescribes medication or modifies clinician-assigned recovery instructions.
 * - Kept strictly distinct from clinician-confirmed review status (`in_review`, `reviewed`).
 */
export function evaluateCheckInReviewFlag(
  input: ReviewFlagInput,
  options: ReviewFlagOptions = {},
): CheckInReviewFlag {
  const configuredThreshold =
    options.elevatedPainThreshold ?? env.CHECKIN_ELEVATED_PAIN_THRESHOLD;
  const threshold = Number.isInteger(configuredThreshold)
    ? Math.min(10, Math.max(1, configuredThreshold))
    : 7;

  const reasons: ReviewFlagReason[] = [];

  if (input.painScore >= threshold) {
    reasons.push({
      code: 'ELEVATED_PAIN',
      label: 'Elevated pain score',
      detail: `Reported pain score (${input.painScore}/10) meets or exceeds the configured review threshold (${threshold}/10).`,
    });
  }

  const concerningObservations = findConcerningWoundObservations(input.woundObservations);
  if (concerningObservations.length > 0) {
    reasons.push({
      code: 'CONCERNING_WOUND_OBSERVATION',
      label: 'Wound observation flagged for review',
      detail: `Reported observation(s) matched configured review terms: ${concerningObservations.join(', ')}.`,
    });
  }

  if (input.overallFeeling === 'struggling') {
    reasons.push({
      code: 'STRUGGLING_FEELING',
      label: 'Overall feeling reported as struggling',
      detail: 'Patient selected "struggling" for overall feeling during this check-in.',
    });
  }

  return {
    flagged: reasons.length > 0,
    reasons,
    evaluatedPainThreshold: threshold,
    classification: 'administrative_triage_support',
    note: REVIEW_FLAG_DISCLAIMER,
  };
}

/**
 * Derives the initial database review_status strictly server-side at submission time.
 * Patients cannot set or override this field.
 */
export function deriveInitialCheckInReviewStatus(
  reviewFlag: CheckInReviewFlag,
): Extract<CheckinReviewStatus, 'not_required' | 'pending_review'> {
  return reviewFlag.flagged ? 'pending_review' : 'not_required';
}
