import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  FileText,
  PhoneCall,
  Pill,
} from 'lucide-react';
import type {
  Appointment,
  CheckInSubmission,
  DemoPatient,
  MedicationItem,
  RecoveryMilestone,
  ScreenId,
} from '../../types/reva';
import {
  calculateProgressPercent,
  FEELING_LABELS,
  getPainDescription,
} from '../../utils/recoveryLogic';
import { DemoNotice } from '../common/DemoNotice';

interface PatientDashboardProps {
  patient: DemoPatient;
  medications: MedicationItem[];
  milestones: RecoveryMilestone[];
  nextAppointment: Appointment;
  latestCheckIn: CheckInSubmission | null;
  onToggleMedication: (id: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenCareTeam: () => void;
  onOpenEmergency: () => void;
}

export function PatientDashboard({
  patient,
  medications,
  milestones,
  nextAppointment,
  latestCheckIn,
  onToggleMedication,
  onNavigate,
  onOpenCareTeam,
  onOpenEmergency,
}: PatientDashboardProps) {
  const completedMilestones = milestones.filter((m) => m.completed).length;
  const milestonePercent = calculateProgressPercent(
    completedMilestones,
    milestones.length,
  );
  const takenMedCount = medications.filter((m) => m.takenToday).length;

  return (
    <div className="space-y-6">
      {/* Greeting header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[13.5px] font-medium text-[#145C50]">
            Patient workspace · Fictional sample data
          </p>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#172623]">
            Good morning, {patient.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#50635E]">
            Day {patient.daysPostDischarge} after {patient.procedure.toLowerCase()} ·{' '}
            {patient.recoveryPhase}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('recovery-plan')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-4 py-2.5 text-sm font-medium text-[#172623] transition-colors hover:bg-[#F0F4F2] whitespace-nowrap shrink-0"
        >
          <FileText className="h-4 w-4 text-[#145C50]" aria-hidden="true" />
          <span>View Recovery Plan</span>
        </button>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recovery Overview Card */}
        <section
          aria-labelledby="recovery-overview-heading"
          className="reva-card p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[13px] font-medium text-[#667A75]">Recovery overview</p>
              <h2
                id="recovery-overview-heading"
                className="mt-1 text-xl font-semibold text-[#172623]"
              >
                Steady early recovery pace
              </h2>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <p className="text-2xl font-bold text-[#145C50]">
                Day {patient.daysPostDischarge}
              </p>
              <p className="text-xs text-[#667A75]">of {patient.totalRecoveryDays} est.</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-[13.5px]">
              <span className="font-medium text-[#3E524D] whitespace-nowrap">
                Milestone progress
              </span>
              <span className="font-semibold text-[#145C50] tabular-nums whitespace-nowrap">
                {completedMilestones} of {milestones.length} ({milestonePercent}%)
              </span>
            </div>
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6EFEA]"
              role="progressbar"
              aria-valuenow={milestonePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Recovery milestone progress"
            >
              <div
                className="h-full rounded-full bg-[#145C50] transition-[width] duration-300"
                style={{ width: `${milestonePercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#EDF2EF] pt-4 text-sm">
            <div>
              <p className="text-xs text-[#667A75]">Assigned clinician</p>
              <p className="mt-0.5 font-medium text-[#172623]">{patient.assignedClinician}</p>
            </div>
            <div>
              <p className="text-xs text-[#667A75]">Caregiver contact</p>
              <p className="mt-0.5 font-medium text-[#172623]">
                {patient.caregiverName} ({patient.caregiverRelation})
              </p>
            </div>
            <div>
              <p className="text-xs text-[#667A75]">Discharged</p>
              <p className="mt-0.5 font-medium text-[#172623] tabular-nums">
                {patient.dischargeDate}
              </p>
            </div>
          </div>
        </section>

        {/* Daily Check-In Card */}
        <section
          aria-labelledby="daily-checkin-card-heading"
          className={`rounded-2xl border p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5 ${
            latestCheckIn
              ? 'border-[#C6E5D6] bg-[#ECF8F2]'
              : 'border-[#DDE6E1] bg-white'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-[#145C50]">Daily check-in</p>
              <span className="text-[12.5px] font-medium text-[#50635E]">
                {latestCheckIn ? 'Submitted today' : 'Due today'}
              </span>
            </div>
            <h2
              id="daily-checkin-card-heading"
              className="text-xl font-semibold text-[#172623]"
            >
              {latestCheckIn
                ? `Pain ${latestCheckIn.painLevel}/10 · ${getPainDescription(latestCheckIn.painLevel)}`
                : 'Share how you feel today'}
            </h2>
            <p className="text-sm leading-relaxed text-[#50635E]">
              {latestCheckIn
                ? `Feeling: ${FEELING_LABELS[latestCheckIn.overallFeeling]}. Logged locally at ${latestCheckIn.submittedAt} (demo only).`
                : 'Takes about one minute to log pain level, mobility, wound observations, and optional notes.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('daily-checkin')}
            className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              latestCheckIn
                ? 'border border-[#145C50]/30 bg-white text-[#145C50] hover:bg-[#F7F9F7]'
                : 'bg-[#145C50] text-white hover:bg-[#0F463D]'
            }`}
          >
            <span>{latestCheckIn ? 'Submit Another Check-In' : 'Complete Check-In'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Medications & Next Appointment */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Today's Medication Card */}
        <section
          aria-labelledby="medications-heading"
          className="reva-card p-5 sm:p-6 lg:col-span-7 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#145C50]">
                <Pill className="h-4 w-4" aria-hidden="true" />
                <span className="text-[13px] font-medium">Today&apos;s medication (sample)</span>
              </div>
              <h2 id="medications-heading" className="text-lg font-semibold text-[#172623]">
                Daily schedule checklist
              </h2>
            </div>
            <span className="text-[13px] font-medium text-[#50635E] tabular-nums whitespace-nowrap">
              {takenMedCount} of {medications.length} checked
            </span>
          </div>

          <ul className="divide-y divide-[#EDF2EF]">
            {medications.map((med) => (
              <li key={med.id}>
                <button
                  type="button"
                  onClick={() => onToggleMedication(med.id)}
                  aria-pressed={med.takenToday}
                  className="flex w-full min-h-[58px] items-start gap-3.5 py-3.5 text-left transition-colors hover:bg-[#F7F9F7] rounded-lg px-2 -mx-2"
                >
                  <span
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      med.takenToday
                        ? 'border-[#145C50] bg-[#145C50] text-white'
                        : 'border-[#C6D5CD] bg-white'
                    }`}
                    aria-hidden="true"
                  >
                    {med.takenToday ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span
                        className={`text-[15px] font-medium ${
                          med.takenToday ? 'text-[#50635E] line-through' : 'text-[#172623]'
                        }`}
                      >
                        {med.name} · {med.dosage}
                      </span>
                      <span className="text-[12.5px] font-medium text-[#667A75] tabular-nums">
                        {med.schedule}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[#50635E]">
                      {med.purpose}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[#667A75]">
            Fictional demo entries only — not medical recommendations. REVA does not diagnose,
            prescribe, or replace professional medical care.
          </p>
        </section>

        {/* Next Appointment Card */}
        <section
          aria-labelledby="next-appointment-heading"
          className="reva-card p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#145C50]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <span className="text-[13px] font-medium">Next appointment (demo)</span>
              </div>
              <h2
                id="next-appointment-heading"
                className="text-lg font-semibold text-[#172623]"
              >
                {nextAppointment.title}
              </h2>
            </div>

            <div className="rounded-xl bg-[#F7F9F7] border border-[#EDF2EF] p-4 space-y-2 tabular-nums">
              <p className="text-lg font-bold text-[#145C50]">
                {nextAppointment.dateLabel} · {nextAppointment.timeLabel}
              </p>
              <p className="text-sm font-medium text-[#172623]">
                {nextAppointment.clinicianName}
              </p>
              <p className="text-[13.5px] text-[#50635E]">
                {nextAppointment.mode} · {nextAppointment.location}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-[#50635E]">
              {nextAppointment.notes}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('recovery-plan')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-4 py-2 text-sm font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7] whitespace-nowrap"
          >
            <span>View follow-up checklist</span>
            <ArrowRight className="h-4 w-4 text-[#50635E]" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Shortcuts Grid */}
      <section aria-labelledby="shortcuts-heading" className="space-y-3">
        <h2 id="shortcuts-heading" className="text-base font-semibold text-[#172623]">
          Quick support shortcuts
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('recovery-plan')}
            className="reva-card p-5 text-left transition-colors hover:border-[#145C50]/40 hover:bg-[#FCFDFC] flex flex-col gap-3 min-h-[120px]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDF3E9] text-[#145C50]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-[#172623]">Recovery Plan</p>
              <p className="mt-0.5 text-[13px] text-[#50635E]">
                Instructions, milestones, and follow-up details.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenCareTeam}
            className="reva-card p-5 text-left transition-colors hover:border-[#145C50]/40 hover:bg-[#FCFDFC] flex flex-col gap-3 min-h-[120px]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDF3E9] text-[#145C50]">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-[#172623]">Contact Care Team</p>
              <p className="mt-0.5 text-[13px] text-[#50635E]">
                Non-urgent demo clinic hours and contacts.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenEmergency}
            className="rounded-2xl border border-[#F2C7C4] bg-white p-5 text-left transition-colors hover:bg-[#FEF8F7] flex flex-col gap-3 min-h-[120px]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEECEB] text-[#B42318]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-[#7A1811]">Emergency Help</p>
              <p className="mt-0.5 text-[13px] text-[#66504D]">
                Urgent symptom guidance (no live dispatch).
              </p>
            </div>
          </button>
        </div>
      </section>

      <DemoNotice
        title="Demo environment:"
        message="Changes to medications and check-ins live only in this browser session and reset on reload. REVA does not diagnose, prescribe, monitor health status in real time, or replace professional medical care."
        variant="neutral"
      />
    </div>
  );
}
