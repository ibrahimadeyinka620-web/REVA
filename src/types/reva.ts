export type UserRole = 'patient' | 'clinician' | 'caregiver';

export type ScreenId =
  | 'welcome'
  | 'patient-dashboard'
  | 'caregiver-dashboard'
  | 'clinician-dashboard'
  | 'recovery-plan'
  | 'daily-checkin';

export type ClinicianSection = 'overview' | 'patients' | 'checkins' | 'appointments';

export type PatientStatus = 'on-track' | 'pending-checkin' | 'needs-review';

export type MobilityStatus =
  | 'independent'
  | 'using-aid'
  | 'limited-movement'
  | 'mostly-resting';

export type WoundConcern =
  | 'none'
  | 'mild-redness'
  | 'increased-drainage'
  | 'dressing-issue'
  | 'warmth-or-fever';

export type OverallFeeling =
  | 'better'
  | 'same'
  | 'tired-or-sore'
  | 'struggling';

export interface MedicationItem {
  id: string;
  name: string;
  dosage: string;
  schedule: string;
  purpose: string;
  takenToday: boolean;
  note?: string;
}

export interface RecoveryMilestone {
  id: string;
  phase: string;
  title: string;
  timeframe: string;
  description: string;
  completed: boolean;
}

export interface RecoveryInstruction {
  id: string;
  category: 'Activity & Mobility' | 'Incision & Wound Care' | 'Medication Guidance' | 'When to Seek Support';
  title: string;
  summary: string;
  details: string[];
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  title: string;
  clinicianName: string;
  department: string;
  scheduledAt: string;
  dateLabel: string;
  timeLabel: string;
  location: string;
  mode: 'In-Person' | 'Video Visit';
  notes: string;
}

export interface CheckInSubmission {
  id: string;
  patientId: string;
  patientName: string;
  submittedAt: string;
  painLevel: number;
  mobility: MobilityStatus;
  woundConcerns: WoundConcern[];
  overallFeeling: OverallFeeling;
  notes: string;
  flaggedForReview: boolean;
  reviewedByClinician: boolean;
  reviewedAt?: string;
}

export interface CheckInFormDraft {
  painLevel: number | null;
  mobility: MobilityStatus | null;
  woundConcerns: WoundConcern[];
  overallFeeling: OverallFeeling | null;
  notes: string;
}

export interface CheckInValidationErrors {
  painLevel?: string;
  mobility?: string;
  woundConcerns?: string;
  overallFeeling?: string;
  notes?: string;
}

export interface DemoPatient {
  id: string;
  mrnDemo: string;
  name: string;
  age: number;
  avatarUrl?: string;
  procedure: string;
  dischargeDate: string;
  daysPostDischarge: number;
  totalRecoveryDays: number;
  recoveryPhase: string;
  assignedClinician: string;
  caregiverName: string;
  caregiverRelation: string;
  status: PatientStatus;
  lastCheckInLabel: string;
  lastPainLevel: number | null;
  nextAppointmentLabel: string;
  milestonesCompleted: number;
  milestonesTotal: number;
  reviewReason?: string;
  recentNote?: string;
}

export interface CareTeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  hours: string;
  phoneDemo: string;
  avatarUrl?: string;
}

export interface ClinicianSummaryStats {
  totalPatients: number;
  pendingCheckIns: number;
  reportsRequiringReview: number;
  upcomingAppointments: number;
}
