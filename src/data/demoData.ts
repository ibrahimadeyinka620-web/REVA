import type {
  Appointment,
  CareTeamMember,
  CheckInSubmission,
  DemoPatient,
  MedicationItem,
  MobilityStatus,
  OverallFeeling,
  RecoveryInstruction,
  RecoveryMilestone,
  UserRole,
  WoundConcern,
} from '../types/reva';

export const DEMO_IMAGES = {
  welcomeHero: '/src/assets/images/welcome_recovery_hero_1798037016131.jpg',
  clinicianAvatar: '/src/assets/images/avatar_clinician_dr_1798037017767.jpg',
  patientAvatar: '/src/assets/images/avatar_patient_maya_1798037017192.jpg',
} as const;

export const ROLE_OPTIONS: Array<{
  role: UserRole;
  title: string;
  personaName: string;
  personaDetail: string;
  description: string;
}> = [
  {
    role: 'patient',
    title: 'Patient',
    personaName: 'Maya Lin',
    personaDetail: 'Day 6 post-discharge · Knee arthroscopy (fictional)',
    description: 'View your daily recovery plan, check off demo medications, and complete a daily check-in.',
  },
  {
    role: 'clinician',
    title: 'Clinician',
    personaName: 'Dr. Claire Bennett',
    personaDetail: 'Orthopedic Recovery Clinic (fictional)',
    description: 'Review assigned demo patients, filter pending check-ins, and manage follow-up schedules.',
  },
  {
    role: 'caregiver',
    title: 'Caregiver',
    personaName: 'Daniel Lin',
    personaDetail: 'Supporting Maya Lin (fictional)',
    description: 'Follow recovery milestones, appointment dates, and non-urgent care team contact details.',
  },
];

export const MOBILITY_OPTIONS: Array<{
  value: MobilityStatus;
  label: string;
  description: string;
}> = [
  {
    value: 'independent',
    label: 'Moving independently',
    description: 'Walking around the home without assistance.',
  },
  {
    value: 'using-aid',
    label: 'Using crutches or aid',
    description: 'Getting around safely with a walking aid.',
  },
  {
    value: 'limited-movement',
    label: 'Limited movement',
    description: 'Short trips only; needing occasional support.',
  },
  {
    value: 'mostly-resting',
    label: 'Resting in bed or chair',
    description: 'Unable to move around much today.',
  },
];

export const WOUND_CONCERN_OPTIONS: Array<{
  value: WoundConcern;
  label: string;
  description: string;
  escalatesReview: boolean;
}> = [
  {
    value: 'none',
    label: 'No concerns',
    description: 'Dressing looks clean, dry, and intact.',
    escalatesReview: false,
  },
  {
    value: 'mild-redness',
    label: 'Mild redness or swelling',
    description: 'Slight irritation around the incision edges.',
    escalatesReview: true,
  },
  {
    value: 'increased-drainage',
    label: 'Increased drainage',
    description: 'More fluid than expected on the dressing.',
    escalatesReview: true,
  },
  {
    value: 'dressing-issue',
    label: 'Dressing came loose',
    description: 'Tape or bandage needs guidance or replacement.',
    escalatesReview: true,
  },
  {
    value: 'warmth-or-fever',
    label: 'Warmth or feverish feeling',
    description: 'Area feels warm to the touch or feels unusually hot.',
    escalatesReview: true,
  },
];

export const OVERALL_FEELING_OPTIONS: Array<{
  value: OverallFeeling;
  label: string;
  description: string;
}> = [
  {
    value: 'better',
    label: 'Better than yesterday',
    description: 'Noticeably more comfortable and rested.',
  },
  {
    value: 'same',
    label: 'About the same',
    description: 'Steady progress without major changes.',
  },
  {
    value: 'tired-or-sore',
    label: 'More tired or sore',
    description: 'Feeling extra fatigue or discomfort today.',
  },
  {
    value: 'struggling',
    label: 'Struggling today',
    description: 'Finding daily tasks difficult right now.',
  },
];

export const INITIAL_MEDICATIONS: MedicationItem[] = [
  {
    id: 'med-1',
    name: 'Sample Pain Reliever A (Fictional Demo)',
    dosage: 'Placeholder dose · 500 mg tablet',
    schedule: 'Morning · 8:00 AM',
    purpose: 'Fictional demo entry — not a medical recommendation',
    takenToday: true,
    note: 'Placeholder item for interface demonstration only.',
  },
  {
    id: 'med-2',
    name: 'Sample Anti-Inflammatory B (Fictional Demo)',
    dosage: 'Placeholder dose · 400 mg tablet',
    schedule: 'Midday · 1:00 PM',
    purpose: 'Fictional demo entry — not a medical recommendation',
    takenToday: false,
    note: 'Placeholder item for interface demonstration only.',
  },
  {
    id: 'med-3',
    name: 'Sample Circulation Tablet C (Fictional Demo)',
    dosage: 'Placeholder dose · 81 mg tablet',
    schedule: 'Evening · 6:00 PM',
    purpose: 'Fictional demo entry — not a medical recommendation',
    takenToday: false,
  },
  {
    id: 'med-4',
    name: 'Sample Evening Tablet A (Fictional Demo)',
    dosage: 'Placeholder dose · 500 mg tablet',
    schedule: 'Night · 9:30 PM',
    purpose: 'Fictional demo entry — not a medical recommendation',
    takenToday: false,
  },
];

export const INITIAL_MILESTONES: RecoveryMilestone[] = [
  {
    id: 'ms-1',
    phase: 'Days 1–2',
    title: 'Rest & swelling baseline',
    timeframe: 'Completed · Dec 18',
    description: 'Keep dressing dry, elevate leg comfortably, and begin short seated ankle pumps.',
    completed: true,
  },
  {
    id: 'ms-2',
    phase: 'Days 3–5',
    title: 'Supported indoor walking',
    timeframe: 'Completed · Dec 21',
    description: 'Take brief supervised walks indoors using crutches as outlined in your sample plan.',
    completed: true,
  },
  {
    id: 'ms-3',
    phase: 'Days 6–10',
    title: 'Daily comfort check-ins & gentle bending',
    timeframe: 'In progress · Target Dec 27',
    description: 'Log daily pain and mobility updates and follow assigned physical therapy warm-ups.',
    completed: false,
  },
  {
    id: 'ms-4',
    phase: 'Days 11–14',
    title: 'Incision check & follow-up visit',
    timeframe: 'Upcoming · Dec 30',
    description: 'Attend scheduled clinic appointment for incision review and progression planning.',
    completed: false,
  },
  {
    id: 'ms-5',
    phase: 'Weeks 3–4',
    title: 'Gradual return to daily routines',
    timeframe: 'Upcoming · Early Jan',
    description: 'Transition toward longer walks once cleared by a qualified clinician.',
    completed: false,
  },
];

export const DEMO_RECOVERY_INSTRUCTIONS: RecoveryInstruction[] = [
  {
    id: 'inst-activity',
    category: 'Activity & Mobility',
    title: 'Sample mobility placeholder (fictional)',
    summary: 'Demonstrates how clinician-assigned movement steps appear after discharge.',
    details: [
      'Fictional demo step: short indoor walks paired with rest periods as written in a real hospital discharge summary.',
      'This placeholder text is not medical advice; follow only instructions provided by your own clinician.',
      'Stop any activity that feels unsafe and consult a qualified healthcare professional.',
    ],
  },
  {
    id: 'inst-wound',
    category: 'Incision & Wound Care',
    title: 'Sample wound care placeholder (fictional)',
    summary: 'Demonstrates how dressing observation reminders appear in REVA.',
    details: [
      'Fictional demo step: keep surgical dressings clean and dry according to your hospital discharge sheet.',
      'Do not rely on demo text for wound care decisions—ask your own care team for specific guidance.',
      'Sample observations entered in REVA stay in this browser session only.',
    ],
  },
  {
    id: 'inst-meds',
    category: 'Medication Guidance',
    title: 'Placeholder medication list only (not a prescription)',
    summary: 'REVA does not prescribe medications, recommend doses, or replace your pharmacist or doctor.',
    details: [
      'All medication names and placeholder doses shown in this app are fictional demo entries.',
      'Never start, stop, or adjust any real medicine or dose based on a demo application.',
      'Verify every prescription directly with your licensed clinician or pharmacist.',
    ],
  },
  {
    id: 'inst-warning',
    category: 'When to Seek Support',
    title: 'Contact pathways & urgent emergency notice',
    summary: 'REVA does not diagnose, monitor symptoms, or connect to emergency services.',
    details: [
      'Non-urgent administrative or scheduling questions should go directly to your real clinic during office hours.',
      'If you experience a medical emergency (such as chest pain, trouble breathing, heavy bleeding, high fever, or sudden calf swelling), contact your local emergency services or go to the nearest emergency department immediately.',
      'Reminder: REVA is a fictional demonstration interface and does not replace professional medical care.',
    ],
  },
];

export const INITIAL_DEMO_PATIENTS: DemoPatient[] = [
  {
    id: 'pat-maya',
    mrnDemo: 'DEMO-1042',
    name: 'Maya Lin',
    age: 34,
    avatarUrl: DEMO_IMAGES.patientAvatar,
    procedure: 'Outpatient Knee Arthroscopy',
    dischargeDate: 'Dec 17, 2026',
    daysPostDischarge: 6,
    totalRecoveryDays: 28,
    recoveryPhase: 'Early Mobility',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Daniel Lin',
    caregiverRelation: 'Spouse',
    status: 'pending-checkin',
    lastCheckInLabel: 'Yesterday, 6:40 PM',
    lastPainLevel: 3,
    nextAppointmentLabel: 'Dec 26 · 10:30 AM',
    milestonesCompleted: 2,
    milestonesTotal: 5,
    recentNote: 'Walking comfortably indoors with crutches; mild evening soreness.',
  },
  {
    id: 'pat-marcus',
    mrnDemo: 'DEMO-1089',
    name: 'Marcus Reid',
    age: 61,
    procedure: 'Right Hip Replacement',
    dischargeDate: 'Dec 15, 2026',
    daysPostDischarge: 8,
    totalRecoveryDays: 42,
    recoveryPhase: 'Home Rehab',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Elena Reid',
    caregiverRelation: 'Daughter',
    status: 'needs-review',
    lastCheckInLabel: 'Today, 7:15 AM',
    lastPainLevel: 7,
    nextAppointmentLabel: 'Dec 24 · 2:00 PM',
    milestonesCompleted: 2,
    milestonesTotal: 6,
    reviewReason: 'Pain increased from 4 to 7 and noted mild redness near dressing.',
    recentNote: 'Had more soreness overnight after standing longer yesterday afternoon.',
  },
  {
    id: 'pat-priya',
    mrnDemo: 'DEMO-1104',
    name: 'Priya Nair',
    age: 48,
    procedure: 'Shoulder Rotator Cuff Repair',
    dischargeDate: 'Dec 12, 2026',
    daysPostDischarge: 11,
    totalRecoveryDays: 45,
    recoveryPhase: 'Protected Healing',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Rohan Nair',
    caregiverRelation: 'Brother',
    status: 'on-track',
    lastCheckInLabel: 'Today, 8:05 AM',
    lastPainLevel: 2,
    nextAppointmentLabel: 'Dec 29 · 9:15 AM',
    milestonesCompleted: 3,
    milestonesTotal: 5,
    recentNote: 'Sleeping better with sling support. No dressing concerns.',
  },
  {
    id: 'pat-samuel',
    mrnDemo: 'DEMO-1127',
    name: 'Samuel Okafor',
    age: 54,
    procedure: 'ACL Reconstruction',
    dischargeDate: 'Dec 19, 2026',
    daysPostDischarge: 4,
    totalRecoveryDays: 35,
    recoveryPhase: 'Rest & Swelling Care',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Tessa Okafor',
    caregiverRelation: 'Sister',
    status: 'needs-review',
    lastCheckInLabel: 'Today, 6:50 AM',
    lastPainLevel: 6,
    nextAppointmentLabel: 'Dec 27 · 11:00 AM',
    milestonesCompleted: 1,
    milestonesTotal: 5,
    reviewReason: 'Reported outer bandage came loose at the lower edge.',
    recentNote: 'Wondering whether it is fine to place extra tape over the loose edge.',
  },
  {
    id: 'pat-hannah',
    mrnDemo: 'DEMO-1153',
    name: 'Hannah Morales',
    age: 29,
    procedure: 'Ankle Ligament Stabilization',
    dischargeDate: 'Dec 16, 2026',
    daysPostDischarge: 7,
    totalRecoveryDays: 28,
    recoveryPhase: 'Early Mobility',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Luis Morales',
    caregiverRelation: 'Parent',
    status: 'pending-checkin',
    lastCheckInLabel: 'Yesterday, 7:10 PM',
    lastPainLevel: 4,
    nextAppointmentLabel: 'Dec 30 · 1:45 PM',
    milestonesCompleted: 2,
    milestonesTotal: 5,
    recentNote: 'Elevation helping keep afternoon swelling comfortable.',
  },
  {
    id: 'pat-arthur',
    mrnDemo: 'DEMO-1180',
    name: 'Arthur Pendelton',
    age: 72,
    procedure: 'Spinal Decompression',
    dischargeDate: 'Dec 10, 2026',
    daysPostDischarge: 13,
    totalRecoveryDays: 42,
    recoveryPhase: 'Guided Walking',
    assignedClinician: 'Dr. Claire Bennett',
    caregiverName: 'Grace Pendelton',
    caregiverRelation: 'Spouse',
    status: 'on-track',
    lastCheckInLabel: 'Today, 7:45 AM',
    lastPainLevel: 2,
    nextAppointmentLabel: 'Jan 4 · 10:00 AM',
    milestonesCompleted: 4,
    milestonesTotal: 6,
    recentNote: 'Completed two short hallway walks with steady footing.',
  },
];

export const INITIAL_CHECKINS: CheckInSubmission[] = [
  {
    id: 'ci-marcus-1',
    patientId: 'pat-marcus',
    patientName: 'Marcus Reid',
    submittedAt: 'Today · 7:15 AM',
    painLevel: 7,
    mobility: 'using-aid',
    woundConcerns: ['mild-redness'],
    overallFeeling: 'tired-or-sore',
    notes: 'Had more soreness overnight after standing longer yesterday afternoon.',
    flaggedForReview: true,
    reviewedByClinician: false,
  },
  {
    id: 'ci-samuel-1',
    patientId: 'pat-samuel',
    patientName: 'Samuel Okafor',
    submittedAt: 'Today · 6:50 AM',
    painLevel: 6,
    mobility: 'limited-movement',
    woundConcerns: ['dressing-issue'],
    overallFeeling: 'same',
    notes: 'Wondering whether it is fine to place extra tape over the loose edge.',
    flaggedForReview: true,
    reviewedByClinician: false,
  },
  {
    id: 'ci-priya-1',
    patientId: 'pat-priya',
    patientName: 'Priya Nair',
    submittedAt: 'Today · 8:05 AM',
    painLevel: 2,
    mobility: 'independent',
    woundConcerns: ['none'],
    overallFeeling: 'better',
    notes: 'Sleeping better with sling support. No dressing concerns.',
    flaggedForReview: false,
    reviewedByClinician: true,
  },
];

function createRelativeSchedule(
  referenceDate: Date,
  offsetDays: number,
  hours: number,
  minutes: number,
): { scheduledAt: string; dateLabel: string; timeLabel: string } {
  const target = new Date(referenceDate.getTime());
  target.setDate(target.getDate() + offsetDays);
  target.setHours(hours, minutes, 0, 0);

  const dateLabel = target.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = target.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return {
    scheduledAt: target.toISOString(),
    dateLabel,
    timeLabel,
  };
}

export function buildDemoAppointments(referenceDate: Date = new Date()): Appointment[] {
  const pastSchedule = createRelativeSchedule(referenceDate, -2, 9, 30);
  const marcusSchedule = createRelativeSchedule(referenceDate, 1, 14, 0);
  const mayaSchedule = createRelativeSchedule(referenceDate, 3, 10, 30);
  const samuelSchedule = createRelativeSchedule(referenceDate, 4, 11, 0);
  const priyaSchedule = createRelativeSchedule(referenceDate, 6, 9, 15);

  return [
    {
      id: 'appt-past-1',
      patientId: 'pat-arthur',
      patientName: 'Arthur Pendelton',
      title: 'Early Discharge Check (Past Demo)',
      clinicianName: 'Dr. Claire Bennett',
      department: 'Orthopedic Recovery Clinic',
      ...pastSchedule,
      location: 'North Pavilion · Suite 304 (fictional demo)',
      mode: 'In-Person',
      notes: 'Completed fictional sample baseline appointment.',
    },
    {
      id: 'appt-1',
      patientId: 'pat-marcus',
      patientName: 'Marcus Reid',
      title: 'Post-Op Wound Check (Demo)',
      clinicianName: 'Dr. Claire Bennett',
      department: 'Orthopedic Recovery Clinic',
      ...marcusSchedule,
      location: 'North Pavilion · Suite 304 (fictional demo)',
      mode: 'In-Person',
      notes: 'Fictional sample note: bring medication list and comfort log.',
    },
    {
      id: 'appt-2',
      patientId: 'pat-maya',
      patientName: 'Maya Lin',
      title: 'Week 1 Follow-Up Visit (Demo)',
      clinicianName: 'Dr. Claire Bennett',
      department: 'Orthopedic Recovery Clinic',
      ...mayaSchedule,
      location: 'North Pavilion · Suite 304 (fictional demo)',
      mode: 'In-Person',
      notes: 'Fictional sample note: bring walking aid for routine follow-up demo.',
    },
    {
      id: 'appt-3',
      patientId: 'pat-samuel',
      patientName: 'Samuel Okafor',
      title: 'Dressing Review Call (Demo)',
      clinicianName: 'Nurse David Park',
      department: 'Post-Discharge Care Team',
      ...samuelSchedule,
      location: 'Secure Video Room (fictional demo)',
      mode: 'Video Visit',
      notes: 'Fictional sample note: demo telehealth check-in placeholder.',
    },
    {
      id: 'appt-4',
      patientId: 'pat-priya',
      patientName: 'Priya Nair',
      title: 'Range-of-Motion Check (Demo)',
      clinicianName: 'Dr. Claire Bennett',
      department: 'Orthopedic Recovery Clinic',
      ...priyaSchedule,
      location: 'North Pavilion · Suite 304 (fictional demo)',
      mode: 'In-Person',
      notes: 'Fictional sample note: routine demo rehabilitation follow-up.',
    },
  ];
}

export const INITIAL_APPOINTMENTS: Appointment[] = buildDemoAppointments(new Date());

export const CARE_TEAM_MEMBERS: CareTeamMember[] = [
  {
    id: 'ct-1',
    name: 'Dr. Claire Bennett',
    role: 'Assigned Orthopedic Clinician (fictional)',
    department: 'North Pavilion Recovery Clinic (demo)',
    hours: 'Mon–Fri · 8:30 AM – 4:30 PM',
    phoneDemo: 'Demo clinic line · Ext. 8200 (fictional)',
    avatarUrl: DEMO_IMAGES.clinicianAvatar,
  },
  {
    id: 'ct-2',
    name: 'David Park, RN',
    role: 'Post-Discharge Care Coordinator (fictional)',
    department: 'Outpatient Recovery Desk (demo)',
    hours: 'Mon–Sat · 8:00 AM – 6:00 PM',
    phoneDemo: 'Demo coordinator line · Ext. 8244 (fictional)',
  },
  {
    id: 'ct-3',
    name: 'Rehabilitation Front Desk',
    role: 'Scheduling & Therapy Desk (fictional)',
    department: 'South Wing · Floor 2 (demo)',
    hours: 'Mon–Fri · 9:00 AM – 5:00 PM',
    phoneDemo: 'Demo scheduling line · Ext. 8290 (fictional)',
  },
];

export const APPOINTMENT_CHECKLIST = [
  'Photo ID and insurance card (for real clinic visits)',
  'Current list of medications and supplements',
  'Questions written down from your recovery week',
  'Supportive clothing that makes the incision easy to access',
];
