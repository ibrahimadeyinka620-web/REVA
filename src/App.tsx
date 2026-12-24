import { useMemo, useState } from 'react';
import { CareTeamModal } from './components/common/CareTeamModal';
import { EmergencyModal } from './components/common/EmergencyModal';
import { AppShell } from './components/layout/AppShell';
import { ClinicianShell } from './components/layout/ClinicianShell';
import { CaregiverDashboard } from './components/screens/CaregiverDashboard';
import { ClinicianDashboard } from './components/screens/ClinicianDashboard';
import { DailyCheckInScreen } from './components/screens/DailyCheckInScreen';
import { PatientDashboard } from './components/screens/PatientDashboard';
import { RecoveryPlanScreen } from './components/screens/RecoveryPlanScreen';
import { WelcomeScreen } from './components/screens/WelcomeScreen';
import {
  INITIAL_APPOINTMENTS,
  INITIAL_CHECKINS,
  INITIAL_DEMO_PATIENTS,
  INITIAL_MEDICATIONS,
  INITIAL_MILESTONES,
} from './data/demoData';
import type {
  CheckInSubmission,
  ClinicianSection,
  DemoPatient,
  MedicationItem,
  MobilityStatus,
  OverallFeeling,
  RecoveryMilestone,
  ScreenId,
  UserRole,
  WoundConcern,
} from './types/reva';
import {
  applyCheckInSubmission,
  calculateClinicianStats,
  getUpcomingAppointments,
  markCheckInReviewed,
  shouldFlagCheckInForReview,
} from './utils/recoveryLogic';

function getInitialScreen(): ScreenId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'patient-dashboard';
    }
  }
  return 'welcome';
}

export default function App() {
  const [selectedRole, setSelectedRole] = useState<UserRole>('patient');
  const [activeScreen, setActiveScreen] = useState<ScreenId>(getInitialScreen);
  const [clinicianSection, setClinicianSection] = useState<ClinicianSection>('overview');

  const [patients, setPatients] = useState<DemoPatient[]>(INITIAL_DEMO_PATIENTS);
  const [medications, setMedications] = useState<MedicationItem[]>(INITIAL_MEDICATIONS);
  const [milestones, setMilestones] = useState<RecoveryMilestone[]>(INITIAL_MILESTONES);
  const [checkIns, setCheckIns] = useState<CheckInSubmission[]>(INITIAL_CHECKINS);
  const [appointments] = useState(INITIAL_APPOINTMENTS);
  const [latestPatientCheckIn, setLatestPatientCheckIn] =
    useState<CheckInSubmission | null>(null);

  const [careTeamModalOpen, setCareTeamModalOpen] = useState(false);
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === 'pat-maya') ?? patients[0],
    [patients],
  );

  const mayaNextAppointment = useMemo(
    () =>
      getUpcomingAppointments(appointments).find((a) => a.patientId === 'pat-maya') ??
      appointments.find((a) => a.patientId === 'pat-maya') ??
      appointments[0],
    [appointments],
  );

  const clinicianStats = useMemo(
    () => calculateClinicianStats(patients, checkIns, appointments),
    [patients, checkIns, appointments],
  );

  const handleContinueFromWelcome = () => {
    window.scrollTo({ top: 0 });
    if (selectedRole === 'clinician') {
      setClinicianSection('overview');
      setActiveScreen('clinician-dashboard');
    } else if (selectedRole === 'caregiver') {
      setActiveScreen('caregiver-dashboard');
    } else {
      setActiveScreen('patient-dashboard');
    }
  };

  const handleNavigate = (screen: ScreenId) => {
    window.scrollTo({ top: 0 });
    setActiveScreen(screen);
  };

  const handleSwitchRole = () => {
    window.scrollTo({ top: 0 });
    setActiveScreen('welcome');
  };

  const handleToggleMedication = (medId: string) => {
    if (selectedRole !== 'patient') return;
    setMedications((prev) =>
      prev.map((item) =>
        item.id === medId ? { ...item, takenToday: !item.takenToday } : item,
      ),
    );
  };

  const handleToggleMilestone = (milestoneId: string) => {
    if (selectedRole !== 'patient') return;
    setMilestones((prev) => {
      const updated = prev.map((item) =>
        item.id === milestoneId ? { ...item, completed: !item.completed } : item,
      );
      const completedCount = updated.filter((m) => m.completed).length;
      setPatients((currentPatients) =>
        currentPatients.map((patient) =>
          patient.id === 'pat-maya'
            ? {
                ...patient,
                milestonesCompleted: completedCount,
                milestonesTotal: updated.length,
              }
            : patient,
        ),
      );
      return updated;
    });
  };

  const handleSubmitCheckIn = (draft: {
    painLevel: number;
    mobility: MobilityStatus;
    woundConcerns: WoundConcern[];
    overallFeeling: OverallFeeling;
    notes: string;
  }): CheckInSubmission => {
    const flagged = shouldFlagCheckInForReview(
      draft.painLevel,
      draft.woundConcerns,
      draft.overallFeeling,
    );
    const submissionTime = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });

    const newCheckIn: CheckInSubmission = {
      id: `ci-maya-${Date.now()}`,
      patientId: activePatient.id,
      patientName: activePatient.name,
      submittedAt: `Today · ${submissionTime}`,
      painLevel: draft.painLevel,
      mobility: draft.mobility,
      woundConcerns: draft.woundConcerns,
      overallFeeling: draft.overallFeeling,
      notes: draft.notes,
      flaggedForReview: flagged,
      reviewedByClinician: false,
    };

    const synced = applyCheckInSubmission(
      patients,
      checkIns,
      newCheckIn,
      `Today, ${submissionTime}`,
    );

    setLatestPatientCheckIn(newCheckIn);
    setCheckIns(synced.checkIns);
    setPatients(synced.patients);

    return newCheckIn;
  };

  const handleMarkCheckInReviewed = (checkInId: string) => {
    const reviewedAt = new Date().toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    const synced = markCheckInReviewed(
      patients,
      checkIns,
      checkInId,
      `Reviewed today at ${reviewedAt}`,
    );
    setCheckIns(synced.checkIns);
    setPatients(synced.patients);
  };

  if (activeScreen === 'welcome') {
    return (
      <WelcomeScreen
        selectedRole={selectedRole}
        onSelectRole={setSelectedRole}
        onContinue={handleContinueFromWelcome}
      />
    );
  }

  if (activeScreen === 'clinician-dashboard') {
    return (
      <ClinicianShell
        activeSection={clinicianSection}
        onSelectSection={setClinicianSection}
        onNavigate={handleNavigate}
        onSwitchRole={handleSwitchRole}
        pendingCount={clinicianStats.pendingCheckIns}
        reviewCount={clinicianStats.reportsRequiringReview}
      >
        <ClinicianDashboard
          activeSection={clinicianSection}
          onSelectSection={setClinicianSection}
          patients={patients}
          checkIns={checkIns}
          appointments={appointments}
          onMarkCheckInReviewed={handleMarkCheckInReviewed}
        />
      </ClinicianShell>
    );
  }

  if (activeScreen === 'recovery-plan' && selectedRole === 'clinician') {
    return (
      <ClinicianShell
        activeSection={clinicianSection}
        onSelectSection={(section) => {
          setClinicianSection(section);
          handleNavigate('clinician-dashboard');
        }}
        onNavigate={handleNavigate}
        onSwitchRole={handleSwitchRole}
        pendingCount={clinicianStats.pendingCheckIns}
        reviewCount={clinicianStats.reportsRequiringReview}
      >
        <RecoveryPlanScreen
          role="clinician"
          patientName={activePatient.name}
          procedure={activePatient.procedure}
          milestones={milestones}
          nextAppointment={mayaNextAppointment}
          onToggleMilestone={handleToggleMilestone}
          onBack={() => handleNavigate('clinician-dashboard')}
          onOpenCareTeam={() => setCareTeamModalOpen(true)}
        />
      </ClinicianShell>
    );
  }

  const shellUserName =
    selectedRole === 'caregiver' ? activePatient.caregiverName : activePatient.name;
  const shellUserAvatar =
    selectedRole === 'caregiver' ? undefined : activePatient.avatarUrl;
  const dashboardScreen: ScreenId =
    selectedRole === 'caregiver' ? 'caregiver-dashboard' : 'patient-dashboard';

  return (
    <>
      <AppShell
        role={selectedRole}
        userName={shellUserName}
        userAvatar={shellUserAvatar}
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        onOpenCareTeam={() => setCareTeamModalOpen(true)}
        onSwitchRole={handleSwitchRole}
      >
        {activeScreen === 'patient-dashboard' ? (
          <PatientDashboard
            patient={activePatient}
            medications={medications}
            milestones={milestones}
            nextAppointment={mayaNextAppointment}
            latestCheckIn={latestPatientCheckIn}
            onToggleMedication={handleToggleMedication}
            onNavigate={handleNavigate}
            onOpenCareTeam={() => setCareTeamModalOpen(true)}
            onOpenEmergency={() => setEmergencyModalOpen(true)}
          />
        ) : null}

        {activeScreen === 'caregiver-dashboard' ? (
          <CaregiverDashboard
            patient={activePatient}
            medications={medications}
            milestones={milestones}
            nextAppointment={mayaNextAppointment}
            latestCheckIn={latestPatientCheckIn}
            onNavigate={handleNavigate}
            onOpenCareTeam={() => setCareTeamModalOpen(true)}
            onOpenEmergency={() => setEmergencyModalOpen(true)}
          />
        ) : null}

        {activeScreen === 'recovery-plan' ? (
          <RecoveryPlanScreen
            role={selectedRole}
            patientName={activePatient.name}
            procedure={activePatient.procedure}
            milestones={milestones}
            nextAppointment={mayaNextAppointment}
            onToggleMilestone={handleToggleMilestone}
            onBack={() => handleNavigate(dashboardScreen)}
            onOpenCareTeam={() => setCareTeamModalOpen(true)}
            onOpenEmergency={() => setEmergencyModalOpen(true)}
          />
        ) : null}

        {activeScreen === 'daily-checkin' && selectedRole === 'patient' ? (
          <DailyCheckInScreen
            onSubmitCheckIn={handleSubmitCheckIn}
            onBack={() => handleNavigate('patient-dashboard')}
          />
        ) : null}
      </AppShell>

      <CareTeamModal
        open={careTeamModalOpen}
        onClose={() => setCareTeamModalOpen(false)}
      />
      <EmergencyModal
        open={emergencyModalOpen}
        onClose={() => setEmergencyModalOpen(false)}
      />
    </>
  );
}
