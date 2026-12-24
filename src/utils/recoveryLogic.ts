import type {
  Appointment,
  CheckInFormDraft,
  CheckInSubmission,
  CheckInValidationErrors,
  ClinicianSummaryStats,
  DemoPatient,
  MobilityStatus,
  OverallFeeling,
  PatientStatus,
  WoundConcern,
} from '../types/reva';

export const STATUS_LABELS: Record<PatientStatus, string> = {
  'on-track': 'On track',
  'pending-checkin': 'Pending check-in',
  'needs-review': 'Needs review',
};

export const MOBILITY_LABELS: Record<MobilityStatus, string> = {
  independent: 'Moving independently',
  'using-aid': 'Using crutches or aid',
  'limited-movement': 'Limited movement',
  'mostly-resting': 'Resting in bed or chair',
};

export const WOUND_LABELS: Record<WoundConcern, string> = {
  none: 'No concerns',
  'mild-redness': 'Mild redness or swelling',
  'increased-drainage': 'Increased drainage',
  'dressing-issue': 'Dressing came loose',
  'warmth-or-fever': 'Warmth or feverish feeling',
};

export const FEELING_LABELS: Record<OverallFeeling, string> = {
  better: 'Better than yesterday',
  same: 'About the same',
  'tired-or-sore': 'More tired or sore',
  struggling: 'Struggling today',
};

export function getPainDescription(painLevel: number): string {
  if (painLevel <= 0) return 'No pain';
  if (painLevel <= 3) return 'Mild';
  if (painLevel <= 6) return 'Moderate';
  if (painLevel <= 8) return 'Significant';
  return 'Severe';
}

export function validateCheckInDraft(draft: CheckInFormDraft): CheckInValidationErrors {
  const errors: CheckInValidationErrors = {};

  if (draft.painLevel === null || draft.painLevel < 0 || draft.painLevel > 10) {
    errors.painLevel = 'Select a pain level from 0 to 10.';
  }
  if (!draft.mobility) {
    errors.mobility = 'Choose your current mobility status.';
  }
  if (draft.woundConcerns.length === 0) {
    errors.woundConcerns = 'Select at least one option, or choose "No concerns".';
  }
  if (!draft.overallFeeling) {
    errors.overallFeeling = 'Choose how you are feeling overall today.';
  }
  if (draft.notes.length > 500) {
    errors.notes = 'Keep optional notes under 500 characters.';
  }

  return errors;
}

export function toggleWoundConcern(
  current: WoundConcern[],
  selected: WoundConcern,
): WoundConcern[] {
  if (selected === 'none') {
    return current.includes('none') ? [] : ['none'];
  }
  const withoutNone = current.filter((item) => item !== 'none');
  if (withoutNone.includes(selected)) {
    return withoutNone.filter((item) => item !== selected);
  }
  return [...withoutNone, selected];
}

export function shouldFlagCheckInForReview(
  painLevel: number,
  woundConcerns: WoundConcern[],
  overallFeeling: OverallFeeling,
): boolean {
  const hasWoundConcern = woundConcerns.some((concern) => concern !== 'none');
  return painLevel >= 7 || hasWoundConcern || overallFeeling === 'struggling';
}

export function filterPatients(
  patients: DemoPatient[],
  searchQuery: string,
  statusFilter: 'all' | PatientStatus,
): DemoPatient[] {
  const normalized = searchQuery.trim().toLowerCase();

  return patients.filter((patient) => {
    const matchesStatus = statusFilter === 'all' || patient.status === statusFilter;
    if (!matchesStatus) return false;
    if (!normalized) return true;

    return (
      patient.name.toLowerCase().includes(normalized) ||
      patient.procedure.toLowerCase().includes(normalized) ||
      patient.mrnDemo.toLowerCase().includes(normalized) ||
      patient.recoveryPhase.toLowerCase().includes(normalized)
    );
  });
}

export function isAppointmentUpcoming(
  appointment: Appointment,
  referenceDate: Date = new Date(),
): boolean {
  const scheduledMs = new Date(appointment.scheduledAt).getTime();
  if (!Number.isFinite(scheduledMs)) return false;
  return scheduledMs > referenceDate.getTime();
}

export function getUpcomingAppointments(
  appointments: Appointment[],
  referenceDate: Date = new Date(),
): Appointment[] {
  return appointments
    .filter((appointment) => isAppointmentUpcoming(appointment, referenceDate))
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
}

export function calculateClinicianStats(
  patients: DemoPatient[],
  checkIns: CheckInSubmission[],
  appointments: Appointment[],
  referenceDate: Date = new Date(),
): ClinicianSummaryStats {
  const pendingCheckIns = patients.filter((p) => p.status === 'pending-checkin').length;
  const reportsRequiringReview = checkIns.filter(
    (c) => c.flaggedForReview && !c.reviewedByClinician,
  ).length;
  const upcomingAppointments = getUpcomingAppointments(
    appointments,
    referenceDate,
  ).length;

  return {
    totalPatients: patients.length,
    pendingCheckIns,
    reportsRequiringReview,
    upcomingAppointments,
  };
}

export function applyCheckInSubmission(
  patients: DemoPatient[],
  checkIns: CheckInSubmission[],
  newCheckIn: CheckInSubmission,
  lastCheckInLabel: string,
): { patients: DemoPatient[]; checkIns: CheckInSubmission[] } {
  const nextCheckIns = [newCheckIn, ...checkIns];
  const concernSummary = newCheckIn.woundConcerns
    .filter((c) => c !== 'none')
    .map((c) => WOUND_LABELS[c])
    .join(', ');

  const nextPatients = patients.map((patient) => {
    if (patient.id !== newCheckIn.patientId) return patient;
    return {
      ...patient,
      status: newCheckIn.flaggedForReview
        ? ('needs-review' as const)
        : ('on-track' as const),
      lastCheckInLabel,
      lastPainLevel: newCheckIn.painLevel,
      reviewReason: newCheckIn.flaggedForReview
        ? `Submitted demo check-in: pain ${newCheckIn.painLevel}/10${
            concernSummary ? `, ${concernSummary}` : ''
          }.`
        : undefined,
      recentNote: newCheckIn.notes || patient.recentNote,
    };
  });

  return { patients: nextPatients, checkIns: nextCheckIns };
}

export function markCheckInReviewed(
  patients: DemoPatient[],
  checkIns: CheckInSubmission[],
  checkInId: string,
  reviewedAt?: string,
): { patients: DemoPatient[]; checkIns: CheckInSubmission[] } {
  const target = checkIns.find((c) => c.id === checkInId);
  if (!target) {
    return { patients, checkIns };
  }

  const nextCheckIns = checkIns.map((c) =>
    c.id === checkInId
      ? {
          ...c,
          reviewedByClinician: true,
          reviewedAt: reviewedAt ?? c.reviewedAt ?? 'Reviewed in demo',
        }
      : c,
  );

  const openFlaggedForPatient = nextCheckIns.filter(
    (c) =>
      c.patientId === target.patientId &&
      c.flaggedForReview &&
      !c.reviewedByClinician,
  );

  const nextPatients = patients.map((patient) => {
    if (patient.id !== target.patientId) return patient;

    if (openFlaggedForPatient.length === 0) {
      return {
        ...patient,
        status: 'on-track' as const,
        reviewReason: undefined,
      };
    }

    const latestOpen = openFlaggedForPatient[0];
    const concernSummary = latestOpen.woundConcerns
      .filter((c) => c !== 'none')
      .map((c) => WOUND_LABELS[c])
      .join(', ');

    return {
      ...patient,
      status: 'needs-review' as const,
      reviewReason: `Submitted demo check-in: pain ${latestOpen.painLevel}/10${
        concernSummary ? `, ${concernSummary}` : ''
      }.`,
    };
  });

  return { patients: nextPatients, checkIns: nextCheckIns };
}

export function calculateProgressPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
}
