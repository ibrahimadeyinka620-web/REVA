import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  Appointment,
  CheckInSubmission,
  ClinicianSection,
  DemoPatient,
  PatientStatus,
} from '../../types/reva';
import {
  calculateClinicianStats,
  calculateProgressPercent,
  FEELING_LABELS,
  filterPatients,
  getPainDescription,
  getUpcomingAppointments,
  MOBILITY_LABELS,
  STATUS_LABELS,
  WOUND_LABELS,
} from '../../utils/recoveryLogic';
import { Avatar } from '../common/Avatar';
import { DemoNotice } from '../common/DemoNotice';
import { ModalShell } from '../common/ModalShell';
import {
  EmptyState,
  ErrorState,
  TableLoadingSkeleton,
} from '../common/StateFeedback';

interface ClinicianDashboardProps {
  activeSection: ClinicianSection;
  onSelectSection: (section: ClinicianSection) => void;
  patients: DemoPatient[];
  checkIns: CheckInSubmission[];
  appointments: Appointment[];
  onMarkCheckInReviewed: (checkInId: string) => void;
}

const FILTER_TABS: Array<{ id: 'all' | PatientStatus; label: string }> = [
  { id: 'all', label: 'All patients' },
  { id: 'needs-review', label: 'Needs review' },
  { id: 'pending-checkin', label: 'Pending check-in' },
  { id: 'on-track', label: 'On track' },
];

function StatusIndicator({ status }: { status: PatientStatus }) {
  if (status === 'needs-review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#B42318] whitespace-nowrap">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'pending-checkin') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#A15C07] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#145C50] whitespace-nowrap">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ClinicianDashboard({
  activeSection,
  onSelectSection,
  patients,
  checkIns,
  appointments,
  onMarkCheckInReviewed,
}: ClinicianDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PatientStatus>('all');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const stats = calculateClinicianStats(patients, checkIns, appointments);
  const upcomingAppointments = getUpcomingAppointments(appointments);
  const filteredPatients = filterPatients(patients, searchQuery, statusFilter);
  const reviewQueue = checkIns.filter(
    (entry) => entry.flaggedForReview && !entry.reviewedByClinician,
  );
  const pendingPatients = patients.filter((p) => p.status === 'pending-checkin');
  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) ?? null;
  const selectedPatientCheckIns = selectedPatient
    ? checkIns.filter((c) => c.patientId === selectedPatient.id)
    : [];

  const handleRefresh = () => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    setHasError(false);
    setIsLoading(true);
    refreshTimerRef.current = window.setTimeout(() => {
      setIsLoading(false);
      refreshTimerRef.current = null;
    }, 450);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
  };

  const kpiCards = [
    {
      label: 'Assigned patients',
      value: stats.totalPatients,
      sublabel: 'Active fictional panel',
      icon: Users,
      tone: 'text-[#145C50]',
      onClick: () => {
        setStatusFilter('all');
        onSelectSection('patients');
      },
    },
    {
      label: 'Pending check-ins',
      value: stats.pendingCheckIns,
      sublabel: 'Awaiting today’s entry',
      icon: Clock,
      tone: 'text-[#A15C07]',
      onClick: () => {
        setStatusFilter('pending-checkin');
        onSelectSection('checkins');
      },
    },
    {
      label: 'Reports to review',
      value: stats.reportsRequiringReview,
      sublabel: 'Demo follow-up queue',
      icon: AlertCircle,
      tone: 'text-[#B42318]',
      onClick: () => {
        setStatusFilter('needs-review');
        onSelectSection('checkins');
      },
    },
    {
      label: 'Upcoming appointments',
      value: stats.upcomingAppointments,
      sublabel: 'Next 14 days (demo)',
      icon: CalendarClock,
      tone: 'text-[#145C50]',
      onClick: () => onSelectSection('appointments'),
    },
  ];

  const headingBySection: Record<ClinicianSection, { title: string; subtitle: string }> = {
    overview: {
      title: 'Assigned patient overview',
      subtitle: 'Monitor fictional post-discharge check-ins, review items, and upcoming follow-ups.',
    },
    patients: {
      title: 'Patient roster',
      subtitle: 'Search, filter, and inspect fictional recovery profiles.',
    },
    checkins: {
      title: 'Check-ins & review queue',
      subtitle: 'Review flagged demo submissions and track pending daily check-ins.',
    },
    appointments: {
      title: 'Upcoming appointments',
      subtitle: 'Scheduled fictional post-discharge clinic and video visits.',
    },
  };

  const headerCopy = headingBySection[activeSection];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[13px] font-medium text-[#145C50]">
            Clinician workspace · Fictional sample data
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#172623]">
            {headerCopy.title}
          </h1>
          <p className="text-sm text-[#50635E]">{headerCopy.subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-4 text-sm font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 text-[#50635E] ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh list
          </button>
        </div>
      </div>

      <DemoNotice
        title="Fictional clinician view:"
        message="Patient names, check-in reports, and schedules are fictional sample data only. REVA does not diagnose, prescribe, replace professional medical care, connect to an EHR, or perform real clinical monitoring."
        variant="neutral"
      />

      {/* 4-column KPI strip */}
      <section aria-label="Clinician summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="reva-card p-5 text-left transition-colors hover:border-[#145C50]/45 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#50635E]">{card.label}</span>
                <Icon className={`h-4 w-4 shrink-0 ${card.tone}`} aria-hidden="true" />
              </div>
              <span className="text-3xl font-bold tracking-tight text-[#172623] tabular-nums">
                {card.value}
              </span>
              <span className="text-xs text-[#667A75]">{card.sublabel}</span>
            </button>
          );
        })}
      </section>

      {/* Review queue & pending check-ins (visible on overview and checkins) */}
      {(activeSection === 'overview' || activeSection === 'checkins') ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <section
            aria-labelledby="review-queue-heading"
            className="reva-card p-5 sm:p-6 xl:col-span-7 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="review-queue-heading" className="text-base font-semibold text-[#172623]">
                  Reports requiring review
                </h2>
                <p className="text-xs text-[#667A75]">
                  Check-ins with elevated pain (7+) or reported wound observations
                </p>
              </div>
              <span className="text-xs font-semibold text-[#B42318] tabular-nums whitespace-nowrap">
                {reviewQueue.length} open
              </span>
            </div>

            {reviewQueue.length === 0 ? (
              <div className="rounded-xl bg-[#ECF8F2] border border-[#C6E5D6] px-4 py-6 text-center">
                <CheckCircle2 className="mx-auto h-5 w-5 text-[#145C50]" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-[#172623]">
                  All flagged demo reports reviewed
                </p>
                <p className="mt-0.5 text-xs text-[#50635E]">
                  New check-ins with high pain or wound concerns will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF2EF]">
                {reviewQueue.map((entry) => (
                  <li key={entry.id} className="py-4 first:pt-1 last:pb-0 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPatientId(entry.patientId)}
                          className="text-[15px] font-semibold text-[#172623] hover:text-[#145C50] hover:underline"
                        >
                          {entry.patientName}
                        </button>
                        <span className="text-xs text-[#667A75] tabular-nums">
                          {entry.submittedAt}
                        </span>
                      </div>
                      <p className="text-[13.5px] font-medium text-[#B42318] tabular-nums">
                        Pain {entry.painLevel}/10 ({getPainDescription(entry.painLevel)}) ·{' '}
                        {entry.woundConcerns.map((c) => WOUND_LABELS[c]).join(', ')}
                      </p>
                      <p className="text-[13.5px] leading-relaxed text-[#50635E]">
                        {entry.notes || `Mobility: ${MOBILITY_LABELS[entry.mobility]}.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onMarkCheckInReviewed(entry.id)}
                      className="min-h-[40px] shrink-0 rounded-xl bg-[#145C50] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0F463D] whitespace-nowrap"
                    >
                      Mark reviewed
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="pending-checkins-heading"
            className="reva-card p-5 sm:p-6 xl:col-span-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="pending-checkins-heading" className="text-base font-semibold text-[#172623]">
                  Pending check-ins
                </h2>
                <p className="text-xs text-[#667A75]">Patients without a check-in today</p>
              </div>
              <span className="text-xs font-semibold text-[#A15C07] tabular-nums whitespace-nowrap">
                {pendingPatients.length} pending
              </span>
            </div>

            {pendingPatients.length === 0 ? (
              <div className="rounded-xl bg-[#F7F9F7] border border-[#EDF2EF] px-4 py-6 text-center">
                <p className="text-sm font-medium text-[#172623]">No pending check-ins</p>
                <p className="mt-0.5 text-xs text-[#50635E]">
                  All fictional patients have completed today&apos;s demo log.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF2EF]">
                {pendingPatients.map((patient) => (
                  <li key={patient.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPatientId(patient.id)}
                      className="flex w-full min-h-[68px] items-start gap-3 py-3 text-left rounded-lg hover:bg-[#F7F9F7] px-2 -mx-2 transition-colors"
                    >
                      <Avatar name={patient.name} src={patient.avatarUrl} size="sm" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-[14.5px] font-semibold text-[#172623]">
                          {patient.name}
                        </p>
                        <p className="text-[13px] text-[#50635E]">
                          {patient.procedure} · Day {patient.daysPostDischarge}
                        </p>
                        <p className="text-xs text-[#667A75] tabular-nums pt-0.5">
                          Last check-in: {patient.lastCheckInLabel}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* Patient roster with search & filters (overview & patients) */}
      {(activeSection === 'overview' || activeSection === 'patients') ? (
        <section aria-labelledby="patient-list-heading" className="reva-card overflow-hidden">
          <div className="border-b border-[#EDF2EF] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 id="patient-list-heading" className="text-base font-semibold text-[#172623]">
                  Assigned patients
                </h2>
                <p className="text-xs text-[#667A75] tabular-nums">
                  Showing {filteredPatients.length} of {patients.length} fictional patients
                </p>
              </div>

              <div className="relative w-full lg:w-[300px]">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667A75]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, procedure, or ID..."
                  aria-label="Search demo patients"
                  className="w-full min-h-[42px] rounded-xl border border-[#C6D5CD] bg-white pl-10 pr-4 text-sm text-[#172623] placeholder:text-[#7E928C] focus:border-[#145C50] focus:outline-none focus:ring-2 focus:ring-[#145C50]/20"
                />
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Filter patients by status"
              className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#F0F4F2] p-1 w-fit"
            >
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[36px] rounded-lg px-3.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#145C50] shadow-xs'
                        : 'text-[#50635E] hover:text-[#172623]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {hasError ? (
            <ErrorState
              title="Could not load demo patient list"
              description="There was a simulated interruption refreshing the list. Retry to display sample patient records."
              onRetry={handleRefresh}
            />
          ) : isLoading ? (
            <TableLoadingSkeleton rows={5} />
          ) : filteredPatients.length === 0 ? (
            <EmptyState
              title="No matching demo patients"
              description="No sample patients matched your current search or status filter."
              action={
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="min-h-[42px] rounded-xl bg-[#145C50] px-5 py-2 text-sm font-medium text-white hover:bg-[#0F463D]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EDF2EF] bg-[#F9FBFA] text-[12.5px] font-medium text-[#50635E]">
                      <th className="py-3 pl-6 pr-4">Patient</th>
                      <th className="py-3 px-4">Procedure</th>
                      <th className="py-3 px-4 text-right">Recovery Day</th>
                      <th className="py-3 px-4 text-right">Last Pain</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 pl-4 pr-6">Next Appointment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2EF] text-sm">
                    {filteredPatients.map((patient) => (
                      <tr
                        key={patient.id}
                        className="transition-colors hover:bg-[#F7F9F7]"
                      >
                        <td className="py-3.5 pl-6 pr-4">
                          <button
                            type="button"
                            onClick={() => setSelectedPatientId(patient.id)}
                            className="flex items-center gap-3 text-left group"
                          >
                            <Avatar name={patient.name} src={patient.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#172623] group-hover:text-[#145C50] group-hover:underline whitespace-nowrap">
                                {patient.name}
                              </p>
                              <p className="text-xs text-[#667A75] font-[var(--font-mono)] tabular-nums">
                                {patient.mrnDemo}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-[#3E524D] whitespace-nowrap">
                          {patient.procedure}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-[#3E524D] whitespace-nowrap">
                          Day {patient.daysPostDischarge}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-[#172623] font-medium whitespace-nowrap">
                          {patient.lastPainLevel !== null ? `${patient.lastPainLevel}/10` : '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusIndicator status={patient.status} />
                        </td>
                        <td className="py-3.5 pl-4 pr-6 text-[#50635E] tabular-nums whitespace-nowrap">
                          {patient.nextAppointmentLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile stacked cards */}
              <ul className="md:hidden divide-y divide-[#EDF2EF]">
                {filteredPatients.map((patient) => (
                  <li key={patient.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPatientId(patient.id)}
                      className="flex w-full items-start gap-3 p-4 text-left hover:bg-[#F7F9F7]"
                    >
                      <Avatar name={patient.name} src={patient.avatarUrl} size="sm" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-semibold text-[#172623]">{patient.name}</p>
                          <span className="text-xs text-[#667A75] tabular-nums shrink-0">
                            Day {patient.daysPostDischarge}
                          </span>
                        </div>
                        <p className="truncate text-[13px] text-[#50635E]">
                          {patient.procedure}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <StatusIndicator status={patient.status} />
                          <span className="text-xs text-[#667A75] tabular-nums">
                            {patient.lastPainLevel !== null
                              ? `Pain ${patient.lastPainLevel}/10`
                              : 'No pain score'}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}

      {/* Upcoming appointments section (overview & appointments) */}
      {(activeSection === 'overview' || activeSection === 'appointments') ? (
        <section aria-labelledby="appointments-list-heading" className="reva-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="appointments-list-heading" className="text-base font-semibold text-[#172623]">
                Upcoming appointments
              </h2>
              <p className="text-xs text-[#667A75]">
                Future scheduled clinic and video follow-ups relative to today (fictional demo)
              </p>
            </div>
            <span className="text-xs font-medium text-[#50635E] tabular-nums">
              {upcomingAppointments.length} upcoming
            </span>
          </div>

          {upcomingAppointments.length === 0 ? (
            <EmptyState
              title="No upcoming demo appointments"
              description="There are no future appointments scheduled in this fictional dataset."
            />
          ) : (
            <ul className="divide-y divide-[#EDF2EF]">
              {upcomingAppointments.map((appt) => (
                <li
                  key={appt.id}
                  className="flex flex-col gap-2 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedPatientId(appt.patientId)}
                        className="text-[15px] font-semibold text-[#172623] hover:text-[#145C50] hover:underline"
                      >
                        {appt.patientName}
                      </button>
                      <span className="text-[13px] text-[#50635E]">{appt.title}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#667A75]">
                      {appt.mode} · {appt.clinicianName} · {appt.location}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-[#145C50] tabular-nums whitespace-nowrap shrink-0">
                    {appt.dateLabel} · {appt.timeLabel}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Patient Detail Modal */}
      <ModalShell
        open={Boolean(selectedPatient)}
        onClose={() => setSelectedPatientId(null)}
        title={selectedPatient ? selectedPatient.name : 'Patient summary'}
        subtitle={
          selectedPatient
            ? `${selectedPatient.mrnDemo} · ${selectedPatient.procedure} (fictional)`
            : undefined
        }
        maxWidth="lg"
      >
        {selectedPatient ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar
                  name={selectedPatient.name}
                  src={selectedPatient.avatarUrl}
                  size="md"
                />
                <div className="text-sm text-[#50635E]">
                  <p className="font-medium text-[#172623]">
                    Age {selectedPatient.age} · Day {selectedPatient.daysPostDischarge} post-discharge
                  </p>
                  <p>
                    Caregiver: {selectedPatient.caregiverName} ({selectedPatient.caregiverRelation})
                  </p>
                </div>
              </div>
              <StatusIndicator status={selectedPatient.status} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-[#F7F9F7] border border-[#EDF2EF] p-4 text-sm tabular-nums">
              <div>
                <p className="text-xs text-[#667A75]">Recovery phase</p>
                <p className="mt-0.5 font-semibold text-[#172623]">
                  {selectedPatient.recoveryPhase}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#667A75]">Last pain score</p>
                <p className="mt-0.5 font-semibold text-[#172623]">
                  {selectedPatient.lastPainLevel !== null
                    ? `${selectedPatient.lastPainLevel} / 10`
                    : 'Not logged'}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-xs text-[#667A75]">Milestones</p>
                <p className="mt-0.5 font-semibold text-[#172623]">
                  {selectedPatient.milestonesCompleted}/{selectedPatient.milestonesTotal} (
                  {calculateProgressPercent(
                    selectedPatient.milestonesCompleted,
                    selectedPatient.milestonesTotal,
                  )}
                  %)
                </p>
              </div>
            </div>

            {selectedPatient.reviewReason ? (
              <div className="rounded-xl border border-[#F2C7C4] bg-[#FEECEB] p-4 text-sm text-[#7A1811]">
                <p className="font-semibold">Demo review note</p>
                <p className="mt-1">{selectedPatient.reviewReason}</p>
              </div>
            ) : null}

            {selectedPatient.recentNote ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#667A75]">Recent patient note (fictional)</p>
                <p className="text-sm leading-relaxed text-[#3E524D]">
                  {selectedPatient.recentNote}
                </p>
              </div>
            ) : null}

            {selectedPatientCheckIns.length > 0 ? (
              <div className="space-y-3 border-t border-[#EDF2EF] pt-4">
                <p className="text-sm font-semibold text-[#172623]">Recent demo check-ins</p>
                {selectedPatientCheckIns.map((ci) => (
                  <div
                    key={ci.id}
                    className="rounded-xl border border-[#DDE6E1] p-4 space-y-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#172623] tabular-nums">
                        Pain {ci.painLevel}/10 · {FEELING_LABELS[ci.overallFeeling]}
                      </span>
                      <span className="text-xs text-[#667A75] tabular-nums">{ci.submittedAt}</span>
                    </div>
                    <p className="text-[#50635E]">
                      Mobility: {MOBILITY_LABELS[ci.mobility]} · Wound:{' '}
                      {ci.woundConcerns.map((w) => WOUND_LABELS[w]).join(', ')}
                    </p>
                    {ci.notes ? <p className="text-[#3E524D]">{ci.notes}</p> : null}
                    {ci.flaggedForReview && !ci.reviewedByClinician ? (
                      <button
                        type="button"
                        onClick={() => onMarkCheckInReviewed(ci.id)}
                        className="mt-1 inline-flex min-h-[40px] items-center rounded-xl bg-[#145C50] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0F463D]"
                      >
                        Mark report reviewed
                      </button>
                    ) : (
                      <p className="text-xs font-medium text-[#145C50]">
                        {ci.reviewedByClinician ? 'Reviewed in demo' : 'No review flag'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSelectedPatientId(null)}
                className="min-h-[42px] rounded-xl border border-[#DDE6E1] px-5 py-2 text-sm font-medium text-[#172623] hover:bg-[#F7F9F7]"
              >
                Close summary
              </button>
            </div>
          </div>
        ) : null}
      </ModalShell>
    </div>
  );
}
