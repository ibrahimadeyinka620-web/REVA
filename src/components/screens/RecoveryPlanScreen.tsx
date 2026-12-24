import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  PhoneCall,
  Square,
} from 'lucide-react';
import {
  APPOINTMENT_CHECKLIST,
  DEMO_RECOVERY_INSTRUCTIONS,
} from '../../data/demoData';
import type { Appointment, RecoveryMilestone, UserRole } from '../../types/reva';
import { calculateProgressPercent } from '../../utils/recoveryLogic';
import { DemoNotice } from '../common/DemoNotice';

interface RecoveryPlanScreenProps {
  role: UserRole;
  patientName: string;
  procedure: string;
  milestones: RecoveryMilestone[];
  nextAppointment: Appointment;
  onToggleMilestone: (id: string) => void;
  onBack: () => void;
  onOpenCareTeam: () => void;
  onOpenEmergency?: () => void;
}

export function RecoveryPlanScreen({
  role,
  patientName,
  procedure,
  milestones,
  nextAppointment,
  onToggleMilestone,
  onBack,
  onOpenCareTeam,
  onOpenEmergency,
}: RecoveryPlanScreenProps) {
  const completedCount = milestones.filter((m) => m.completed).length;
  const percent = calculateProgressPercent(completedCount, milestones.length);
  const canEditMilestones = role === 'patient';

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#145C50] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </button>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[13px] font-medium text-[#145C50]">
              Sample recovery plan · {patientName}
            </p>
            <h1 className="mt-1 text-2xl sm:text-[30px] font-bold tracking-tight text-[#172623]">
              {procedure}
            </h1>
          </div>
          <p className="text-sm font-medium text-[#50635E] tabular-nums">
            {completedCount} of {milestones.length} milestones complete ({percent}%)
          </p>
        </div>
      </div>

      {/* Prominent distinction between demo instructions and real medical guidance */}
      <DemoNotice
        title="Demo instructions only — not real medical guidance."
        message="All care steps, timeframes, and warnings below are fictional placeholder content. REVA does not diagnose, prescribe, or replace professional medical care. Always follow written discharge instructions from your own hospital or clinician."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Instructions column */}
        <section
          aria-labelledby="instructions-heading"
          className="lg:col-span-7 space-y-4"
        >
          <h2 id="instructions-heading" className="text-lg font-semibold text-[#172623]">
            Clinician-assigned instructions (fictional sample)
          </h2>

          <div className="space-y-4">
            {DEMO_RECOVERY_INSTRUCTIONS.map((instruction) => (
              <article key={instruction.id} className="reva-card p-5 sm:p-6 space-y-3">
                <div className="space-y-1">
                  <p className="text-[12.5px] font-medium text-[#145C50]">
                    {instruction.category}
                  </p>
                  <h3 className="text-[17px] font-semibold text-[#172623]">
                    {instruction.title}
                  </h3>
                  <p className="text-sm text-[#50635E]">{instruction.summary}</p>
                </div>
                <ul className="space-y-2 border-t border-[#EDF2EF] pt-3 text-[14px] leading-relaxed text-[#3E524D]">
                  {instruction.details.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#145C50]"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* Milestones & Follow-Up column */}
        <div className="lg:col-span-5 space-y-6">
          <section aria-labelledby="milestones-heading" className="reva-card p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 id="milestones-heading" className="text-lg font-semibold text-[#172623]">
                Recovery milestones
              </h2>
              <p className="text-xs text-[#667A75]">
                {canEditMilestones
                  ? 'Select a milestone to toggle completion in this demo.'
                  : role === 'caregiver'
                    ? 'Read-only caregiver view — instructions and milestones cannot be edited.'
                    : 'Shared milestone view (fictional demo progress).'}
              </p>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6EFEA]">
              <div
                className="h-full rounded-full bg-[#145C50] transition-[width] duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>

            <ol className="divide-y divide-[#EDF2EF]">
              {milestones.map((milestone) => (
                <li key={milestone.id} className="py-3.5 first:pt-1 last:pb-0">
                  {canEditMilestones ? (
                    <button
                      type="button"
                      onClick={() => onToggleMilestone(milestone.id)}
                      aria-pressed={milestone.completed}
                      className="flex w-full items-start gap-3 text-left rounded-lg hover:bg-[#F7F9F7] p-1.5 -m-1.5 transition-colors"
                    >
                      <span
                        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          milestone.completed
                            ? 'border-[#145C50] bg-[#145C50] text-white'
                            : 'border-[#C6D5CD] bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {milestone.completed ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12px] font-medium text-[#667A75] tabular-nums">
                          {milestone.phase} · {milestone.timeframe}
                        </span>
                        <span
                          className={`mt-0.5 block text-[14.5px] font-semibold ${
                            milestone.completed ? 'text-[#50635E] line-through' : 'text-[#172623]'
                          }`}
                        >
                          {milestone.title}
                        </span>
                        <span className="mt-1 block text-[13px] leading-snug text-[#50635E]">
                          {milestone.description}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-start gap-3">
                      {milestone.completed ? (
                        <CheckSquare
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#145C50]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#8FA29C]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-[#667A75] tabular-nums">
                          {milestone.phase} · {milestone.timeframe}
                        </p>
                        <p className="mt-0.5 text-[14.5px] font-semibold text-[#172623]">
                          {milestone.title}
                        </p>
                        <p className="mt-1 text-[13px] leading-snug text-[#50635E]">
                          {milestone.description}
                        </p>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="followup-heading" className="reva-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#145C50]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <h2 id="followup-heading" className="text-base font-semibold text-[#172623]">
                Follow-up information (fictional demo)
              </h2>
            </div>

            <div className="rounded-xl bg-[#F7F9F7] border border-[#EDF2EF] p-4 space-y-1.5 text-sm tabular-nums">
              <p className="font-semibold text-[#172623]">{nextAppointment.title}</p>
              <p className="font-medium text-[#145C50]">
                {nextAppointment.dateLabel} · {nextAppointment.timeLabel}
              </p>
              <p className="text-[#50635E]">{nextAppointment.clinicianName}</p>
              <p className="text-[#50635E]">
                {nextAppointment.mode} · {nextAppointment.location}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-[#172623]">
                What to bring to a follow-up visit
              </p>
              <ul className="space-y-1.5 text-[13.5px] text-[#3E524D]">
                {APPOINTMENT_CHECKLIST.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#145C50]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {role !== 'clinician' ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onOpenCareTeam}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-4 py-2 text-sm font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7]"
                >
                  <PhoneCall className="h-4 w-4 text-[#145C50]" aria-hidden="true" />
                  Contact Care Team (demo)
                </button>
                {onOpenEmergency ? (
                  <button
                    type="button"
                    onClick={onOpenEmergency}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F2C7C4] bg-[#FEF8F7] px-4 py-2 text-sm font-medium text-[#7A1811] transition-colors hover:bg-[#FEECEB]"
                  >
                    <AlertTriangle className="h-4 w-4 text-[#B42318]" aria-hidden="true" />
                    Emergency Help guidance
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
