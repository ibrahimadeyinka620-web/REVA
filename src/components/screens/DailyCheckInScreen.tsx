import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  MOBILITY_OPTIONS,
  OVERALL_FEELING_OPTIONS,
  WOUND_CONCERN_OPTIONS,
} from '../../data/demoData';
import type {
  CheckInFormDraft,
  CheckInSubmission,
  CheckInValidationErrors,
} from '../../types/reva';
import {
  FEELING_LABELS,
  getPainDescription,
  MOBILITY_LABELS,
  toggleWoundConcern,
  validateCheckInDraft,
  WOUND_LABELS,
} from '../../utils/recoveryLogic';
import { DemoNotice } from '../common/DemoNotice';

interface DailyCheckInScreenProps {
  onSubmitCheckIn: (draft: Required<Omit<CheckInFormDraft, 'painLevel' | 'mobility' | 'overallFeeling'>> & {
    painLevel: number;
    mobility: NonNullable<CheckInFormDraft['mobility']>;
    overallFeeling: NonNullable<CheckInFormDraft['overallFeeling']>;
  }) => CheckInSubmission;
  onBack: () => void;
}

const PAIN_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function DailyCheckInScreen({
  onSubmitCheckIn,
  onBack,
}: DailyCheckInScreenProps) {
  const [draft, setDraft] = useState<CheckInFormDraft>({
    painLevel: null,
    mobility: null,
    woundConcerns: [],
    overallFeeling: null,
    notes: '',
  });
  const [errors, setErrors] = useState<CheckInValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<CheckInSubmission | null>(null);
  const submitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const validationErrors = validateCheckInDraft(draft);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
    }

    submitTimerRef.current = window.setTimeout(() => {
      const saved = onSubmitCheckIn({
        painLevel: draft.painLevel as number,
        mobility: draft.mobility as NonNullable<CheckInFormDraft['mobility']>,
        woundConcerns: draft.woundConcerns,
        overallFeeling: draft.overallFeeling as NonNullable<CheckInFormDraft['overallFeeling']>,
        notes: draft.notes.trim(),
      });
      submitTimerRef.current = null;
      setSubmitting(false);
      setConfirmation(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 350);
  };

  const handleResetForm = () => {
    setDraft({
      painLevel: null,
      mobility: null,
      woundConcerns: [],
      overallFeeling: null,
      notes: '',
    });
    setErrors({});
    setConfirmation(null);
  };

  if (confirmation) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div
          role="status"
          className="reva-card-elevated p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col items-start gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DDF3E9] text-[#145C50]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[#145C50]">
                Demo check-in saved · {confirmation.submittedAt}
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-[#172623]">
                Thank you for checking in
              </h1>
              <p className="text-sm leading-relaxed text-[#50635E]">
                Your fictional check-in has been recorded inside this preview session so you can
                see how it appears on both the Patient and Clinician dashboards.
              </p>
            </div>
          </div>

          <dl className="divide-y divide-[#EDF2EF] rounded-xl border border-[#DDE6E1] bg-[#F7F9F7] px-4 py-1 text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[#50635E]">Pain level</dt>
              <dd className="font-semibold text-[#172623] tabular-nums">
                {confirmation.painLevel} / 10 ({getPainDescription(confirmation.painLevel)})
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[#50635E]">Mobility status</dt>
              <dd className="font-medium text-[#172623] text-right">
                {MOBILITY_LABELS[confirmation.mobility]}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-[#50635E]">Wound concerns</dt>
              <dd className="font-medium text-[#172623] text-right">
                {confirmation.woundConcerns.map((c) => WOUND_LABELS[c]).join(', ')}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[#50635E]">Overall feeling</dt>
              <dd className="font-medium text-[#172623] text-right">
                {FEELING_LABELS[confirmation.overallFeeling]}
              </dd>
            </div>
            {confirmation.notes ? (
              <div className="py-3 space-y-1">
                <dt className="text-[#50635E]">Optional notes</dt>
                <dd className="text-[#172623] leading-relaxed">{confirmation.notes}</dd>
              </div>
            ) : null}
          </dl>

          <DemoNotice
            title="No clinical monitoring:"
            message={
              confirmation.flaggedForReview
                ? 'In this demo, a score of 7+ or a wound concern adds a fictional review item to the Clinician view. REVA does not diagnose, prescribe, or replace professional medical care — for urgent symptoms, contact your local emergency services or go to the nearest emergency department.'
                : 'This submission stays inside your browser session only. REVA does not diagnose, prescribe, monitor symptoms, or replace professional medical care.'
            }
          />

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={onBack}
              className="flex-1 min-h-[48px] rounded-xl bg-[#145C50] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F463D]"
            >
              Return to Dashboard
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="flex-1 min-h-[48px] rounded-xl border border-[#DDE6E1] bg-white px-5 py-2.5 text-sm font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7]"
            >
              Submit Another Check-In
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#145C50] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </button>

        <div className="space-y-1">
          <p className="text-[13px] font-medium text-[#145C50]">
            Patient check-in · Fictional demo form
          </p>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#172623]">
            Daily Check-In
          </h1>
          <p className="text-sm leading-relaxed text-[#50635E]">
            Share how your recovery feels today. All responses stay in this demo session only.
          </p>
        </div>
      </div>

      <DemoNotice
        title="Important:"
        message="REVA does not diagnose, prescribe, replace professional medical care, or trigger live clinician monitoring. If you experience a medical emergency, contact your local emergency services or go to the nearest emergency department immediately."
        variant="neutral"
      />

      {Object.keys(errors).length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F2C7C4] bg-[#FEECEB] p-4 text-sm text-[#7A1811]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" aria-hidden="true" />
          <div>
            <p className="font-semibold">Please complete the highlighted fields</p>
            <p className="mt-0.5">Select an option for each required question before submitting.</p>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Pain level 0 to 10 */}
        <fieldset className="reva-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <legend className="text-[16px] font-semibold text-[#172623]">
              1. Current pain level (0 to 10)
            </legend>
            {draft.painLevel !== null ? (
              <span className="text-sm font-semibold text-[#145C50] tabular-nums">
                {draft.painLevel} / 10 · {getPainDescription(draft.painLevel)}
              </span>
            ) : (
              <span className="text-xs text-[#667A75]">Required</span>
            )}
          </div>

          <div
            className="grid grid-cols-6 sm:grid-cols-11 gap-2"
            role="group"
            aria-label="Pain level scale from 0 to 10"
          >
            {PAIN_SCALE.map((value) => {
              const selected = draft.painLevel === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`Pain level ${value}, ${getPainDescription(value)}`}
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, painLevel: value }));
                    if (errors.painLevel) {
                      setErrors((prev) => ({ ...prev, painLevel: undefined }));
                    }
                  }}
                  className={`min-h-[46px] rounded-xl border text-[15px] font-semibold tabular-nums transition-colors ${
                    selected
                      ? value >= 7
                        ? 'border-[#B42318] bg-[#B42318] text-white'
                        : 'border-[#145C50] bg-[#145C50] text-white'
                      : 'border-[#DDE6E1] bg-white text-[#172623] hover:border-[#145C50]/50 hover:bg-[#ECF8F2]'
                  }`}
                >
                  {value}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between text-xs text-[#667A75]">
            <span>0 · No pain</span>
            <span>5 · Moderate</span>
            <span>10 · Severe</span>
          </div>
          {errors.painLevel ? (
            <p className="text-[13px] font-medium text-[#B42318]">{errors.painLevel}</p>
          ) : null}
        </fieldset>

        {/* Mobility status */}
        <fieldset className="reva-card p-5 sm:p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <legend className="text-[16px] font-semibold text-[#172623]">
              2. Mobility status today
            </legend>
            <span className="text-xs text-[#667A75]">Required</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {MOBILITY_OPTIONS.map((option) => {
              const selected = draft.mobility === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, mobility: option.value }));
                    if (errors.mobility) {
                      setErrors((prev) => ({ ...prev, mobility: undefined }));
                    }
                  }}
                  className={`flex min-h-[72px] flex-col items-start justify-center rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-[#145C50] bg-[#ECF8F2]'
                      : 'border-[#DDE6E1] bg-white hover:bg-[#F7F9F7]'
                  }`}
                >
                  <span className="text-[14.5px] font-semibold text-[#172623]">
                    {option.label}
                  </span>
                  <span className="mt-0.5 text-[13px] text-[#50635E]">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {errors.mobility ? (
            <p className="text-[13px] font-medium text-[#B42318]">{errors.mobility}</p>
          ) : null}
        </fieldset>

        {/* Wound concern selection */}
        <fieldset className="reva-card p-5 sm:p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <legend className="text-[16px] font-semibold text-[#172623]">
              3. Incision or wound observations
            </legend>
            <span className="text-xs text-[#667A75]">Select all that apply</span>
          </div>

          <div className="space-y-2.5">
            {WOUND_CONCERN_OPTIONS.map((option) => {
              const selected = draft.woundConcerns.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDraft((prev) => ({
                      ...prev,
                      woundConcerns: toggleWoundConcern(prev.woundConcerns, option.value),
                    }));
                    if (errors.woundConcerns) {
                      setErrors((prev) => ({ ...prev, woundConcerns: undefined }));
                    }
                  }}
                  className={`flex w-full min-h-[58px] items-start gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors ${
                    selected
                      ? 'border-[#145C50] bg-[#ECF8F2]'
                      : 'border-[#DDE6E1] bg-white hover:bg-[#F7F9F7]'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      selected
                        ? 'border-[#145C50] bg-[#145C50] text-white'
                        : 'border-[#C6D5CD] bg-white'
                    }`}
                    aria-hidden="true"
                  >
                    {selected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold text-[#172623]">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[#50635E]">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {errors.woundConcerns ? (
            <p className="text-[13px] font-medium text-[#B42318]">{errors.woundConcerns}</p>
          ) : null}
        </fieldset>

        {/* Overall feeling */}
        <fieldset className="reva-card p-5 sm:p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <legend className="text-[16px] font-semibold text-[#172623]">
              4. Overall feeling today
            </legend>
            <span className="text-xs text-[#667A75]">Required</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OVERALL_FEELING_OPTIONS.map((option) => {
              const selected = draft.overallFeeling === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, overallFeeling: option.value }));
                    if (errors.overallFeeling) {
                      setErrors((prev) => ({ ...prev, overallFeeling: undefined }));
                    }
                  }}
                  className={`flex min-h-[70px] flex-col items-start justify-center rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-[#145C50] bg-[#ECF8F2]'
                      : 'border-[#DDE6E1] bg-white hover:bg-[#F7F9F7]'
                  }`}
                >
                  <span className="text-[14.5px] font-semibold text-[#172623]">
                    {option.label}
                  </span>
                  <span className="mt-0.5 text-[13px] text-[#50635E]">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {errors.overallFeeling ? (
            <p className="text-[13px] font-medium text-[#B42318]">{errors.overallFeeling}</p>
          ) : null}
        </fieldset>

        {/* Optional notes */}
        <div className="reva-card p-5 sm:p-6 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="checkin-notes" className="text-[16px] font-semibold text-[#172623]">
              5. Optional notes
            </label>
            <span className="text-xs text-[#667A75] tabular-nums">
              {draft.notes.length} / 500
            </span>
          </div>
          <p className="text-[13px] text-[#50635E]">
            Add any extra context you would like to remember for your follow-up appointment.
          </p>
          <textarea
            id="checkin-notes"
            rows={4}
            maxLength={500}
            value={draft.notes}
            onChange={(e) => {
              setDraft((prev) => ({ ...prev, notes: e.target.value }));
              if (errors.notes) {
                setErrors((prev) => ({ ...prev, notes: undefined }));
              }
            }}
            placeholder="Example: Slept well last night, mild stiffness after walking to the kitchen."
            className="w-full rounded-xl border border-[#C6D5CD] bg-white px-4 py-3 text-[14.5px] text-[#172623] placeholder:text-[#7E928C] focus:border-[#145C50] focus:outline-none focus:ring-2 focus:ring-[#145C50]/20"
          />
          {errors.notes ? (
            <p className="text-[13px] font-medium text-[#B42318]">{errors.notes}</p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[48px] rounded-xl border border-[#DDE6E1] bg-white px-5 py-2.5 text-sm font-medium text-[#3E524D] hover:bg-[#F7F9F7]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#145C50] px-7 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#0F463D] disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Submitting demo check-in...</span>
              </>
            ) : (
              <span>Submit Daily Check-In</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
