import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FileText,
  HeartHandshake,
  PhoneCall,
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
import { Avatar } from '../common/Avatar';
import { DemoNotice } from '../common/DemoNotice';

interface CaregiverDashboardProps {
  patient: DemoPatient;
  medications: MedicationItem[];
  milestones: RecoveryMilestone[];
  nextAppointment: Appointment;
  latestCheckIn: CheckInSubmission | null;
  onNavigate: (screen: ScreenId) => void;
  onOpenCareTeam: () => void;
  onOpenEmergency: () => void;
}

export function CaregiverDashboard({
  patient,
  medications,
  milestones,
  nextAppointment,
  latestCheckIn,
  onNavigate,
  onOpenCareTeam,
  onOpenEmergency,
}: CaregiverDashboardProps) {
  const completedMilestones = milestones.filter((m) => m.completed).length;
  const milestonePercent = calculateProgressPercent(
    completedMilestones,
    milestones.length,
  );
  const takenMedCount = medications.filter((m) => m.takenToday).length;
  const remainingMeds = medications.filter((m) => !m.takenToday);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[13.5px] font-medium text-[#145C50]">
            Caregiver workspace · Fictional sample data
          </p>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#172623]">
            Supporting {patient.name}
          </h1>
          <p className="text-sm text-[#50635E]">
            Day {patient.daysPostDischarge} after {patient.procedure.toLowerCase()} · Shared view for{' '}
            {patient.caregiverName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('recovery-plan')}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#145C50] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F463D] whitespace-nowrap shrink-0"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>View Recovery Plan</span>
        </button>
      </div>

      <DemoNotice
        title="Read-only shared caregiver preview."
        message="This fictional dashboard summarizes milestones, demo medications, appointment times, and non-urgent clinic contacts. Caregivers cannot modify clinician-assigned medications or treatment instructions. REVA does not diagnose, prescribe, or replace professional medical care."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Patient status card */}
        <section className="reva-card p-5 sm:p-6 lg:col-span-7 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={patient.name} src={patient.avatarUrl} size="lg" />
            <div className="min-w-0">
              <p className="text-lg font-semibold text-[#172623]">{patient.name}</p>
              <p className="text-sm text-[#50635E]">
                {patient.recoveryPhase} · Discharged {patient.dischargeDate}
              </p>
              <p className="mt-1 text-[13px] text-[#145C50] font-medium tabular-nums">
                {completedMilestones} of {milestones.length} sample milestones completed ({milestonePercent}%)
              </p>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6EFEA]">
            <div
              className="h-full rounded-full bg-[#145C50] transition-[width] duration-300"
              style={{ width: `${milestonePercent}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#EDF2EF] pt-4 text-sm">
            <div>
              <p className="text-xs text-[#667A75]">Latest check-in summary</p>
              <p className="mt-1 font-medium text-[#172623]">
                {latestCheckIn
                  ? `Pain ${latestCheckIn.painLevel}/10 (${getPainDescription(latestCheckIn.painLevel)})`
                  : `Yesterday · Pain ${patient.lastPainLevel ?? 3}/10`}
              </p>
              <p className="mt-0.5 text-[13px] text-[#50635E]">
                {latestCheckIn
                  ? FEELING_LABELS[latestCheckIn.overallFeeling]
                  : 'Waiting for today’s check-in'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#667A75]">
                Today&apos;s demo medication checklist (read-only)
              </p>
              <p className="mt-1 font-medium text-[#172623] tabular-nums">
                {takenMedCount} of {medications.length} checked off
              </p>
              <p className="mt-0.5 text-[13px] text-[#50635E]">
                {remainingMeds.length > 0
                  ? `Next listed: ${remainingMeds[0].name} (${remainingMeds[0].schedule})`
                  : 'All sample doses checked for today'}
              </p>
            </div>
          </div>
        </section>

        {/* Next Appointment Card */}
        <section className="reva-card p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[#145C50]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span className="text-[13px] font-medium">Upcoming follow-up (demo)</span>
            </div>
            <h2 className="text-lg font-semibold text-[#172623]">{nextAppointment.title}</h2>
            <div className="rounded-xl bg-[#F7F9F7] border border-[#EDF2EF] p-4 space-y-1 text-sm tabular-nums">
              <p className="font-bold text-[#145C50]">
                {nextAppointment.dateLabel} · {nextAppointment.timeLabel}
              </p>
              <p className="text-[#172623] font-medium">{nextAppointment.clinicianName}</p>
              <p className="text-[#50635E]">
                {nextAppointment.mode} · {nextAppointment.location}
              </p>
            </div>
            <p className="text-[13.5px] leading-relaxed text-[#50635E]">
              {nextAppointment.notes}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('recovery-plan')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDE6E1] px-4 py-2 text-sm font-medium text-[#172623] hover:bg-[#F7F9F7]"
          >
            <span>Open visit preparation checklist</span>
            <ArrowRight className="h-4 w-4 text-[#50635E]" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Helpful caregiver actions */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="reva-card p-5 space-y-2">
          <HeartHandshake className="h-5 w-5 text-[#145C50]" aria-hidden="true" />
          <h3 className="text-[15px] font-semibold text-[#172623]">How to support today</h3>
          <p className="text-[13.5px] leading-relaxed text-[#50635E]">
            Ask if Maya needs water, ice pack rotation, or help preparing for the upcoming
            follow-up appointment.
          </p>
          <p className="inline-flex items-center gap-1.5 pt-1 text-xs text-[#667A75]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#145C50]" aria-hidden="true" />
            Non-medical reminder only
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCareTeam}
          className="reva-card p-5 text-left transition-colors hover:border-[#145C50]/40 flex flex-col justify-between gap-3"
        >
          <PhoneCall className="h-5 w-5 text-[#145C50]" aria-hidden="true" />
          <div>
            <p className="text-[15px] font-semibold text-[#172623]">Contact Care Team</p>
            <p className="mt-0.5 text-[13.5px] text-[#50635E]">
              View fictional clinic hours and non-urgent clinic desk details.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenEmergency}
          className="rounded-2xl border border-[#F2C7C4] bg-white p-5 text-left transition-colors hover:bg-[#FEF8F7] flex flex-col justify-between gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-[#B42318]" aria-hidden="true" />
          <div>
            <p className="text-[15px] font-semibold text-[#7A1811]">Emergency Help</p>
            <p className="mt-0.5 text-[13.5px] text-[#66504D]">
              Urgent symptom guidance (no live emergency service integration).
            </p>
          </div>
        </button>
      </section>
    </div>
  );
}
