import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCheckInSubmission,
  calculateClinicianStats,
  calculateProgressPercent,
  filterPatients,
  getPainDescription,
  getUpcomingAppointments,
  isAppointmentUpcoming,
  markCheckInReviewed,
  shouldFlagCheckInForReview,
  toggleWoundConcern,
  validateCheckInDraft,
} from './recoveryLogic';
import {
  buildDemoAppointments,
  INITIAL_APPOINTMENTS,
  INITIAL_CHECKINS,
  INITIAL_DEMO_PATIENTS,
} from '../data/demoData';

test('getPainDescription maps 0–10 pain scores accurately', () => {
  assert.equal(getPainDescription(0), 'No pain');
  assert.equal(getPainDescription(2), 'Mild');
  assert.equal(getPainDescription(5), 'Moderate');
  assert.equal(getPainDescription(7), 'Significant');
  assert.equal(getPainDescription(10), 'Severe');
});

test('validateCheckInDraft reports errors for empty fields and passes when complete', () => {
  const emptyErrors = validateCheckInDraft({
    painLevel: null,
    mobility: null,
    woundConcerns: [],
    overallFeeling: null,
    notes: '',
  });
  assert.ok(emptyErrors.painLevel);
  assert.ok(emptyErrors.mobility);
  assert.ok(emptyErrors.woundConcerns);
  assert.ok(emptyErrors.overallFeeling);

  const validErrors = validateCheckInDraft({
    painLevel: 4,
    mobility: 'using-aid',
    woundConcerns: ['none'],
    overallFeeling: 'same',
    notes: 'Doing fine.',
  });
  assert.equal(Object.keys(validErrors).length, 0);
});

test('validateCheckInDraft enforces max notes length', () => {
  const errors = validateCheckInDraft({
    painLevel: 2,
    mobility: 'independent',
    woundConcerns: ['none'],
    overallFeeling: 'better',
    notes: 'x'.repeat(501),
  });
  assert.ok(errors.notes);
});

test('toggleWoundConcern treats "none" as mutually exclusive with other options', () => {
  assert.deepEqual(toggleWoundConcern(['none'], 'mild-redness'), ['mild-redness']);
  assert.deepEqual(
    toggleWoundConcern(['mild-redness', 'dressing-issue'], 'none'),
    ['none'],
  );
  assert.deepEqual(
    toggleWoundConcern(['mild-redness'], 'dressing-issue'),
    ['mild-redness', 'dressing-issue'],
  );
  assert.deepEqual(toggleWoundConcern(['mild-redness'], 'mild-redness'), []);
});

test('shouldFlagCheckInForReview flags pain >= 7, wound concerns, or struggling feeling', () => {
  assert.equal(shouldFlagCheckInForReview(3, ['none'], 'better'), false);
  assert.equal(shouldFlagCheckInForReview(7, ['none'], 'same'), true);
  assert.equal(shouldFlagCheckInForReview(2, ['mild-redness'], 'same'), true);
  assert.equal(shouldFlagCheckInForReview(3, ['none'], 'struggling'), true);
});

test('filterPatients searches by name, procedure, or ID and filters by status', () => {
  const byName = filterPatients(INITIAL_DEMO_PATIENTS, 'maya', 'all');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 'pat-maya');

  const byProcedure = filterPatients(INITIAL_DEMO_PATIENTS, 'hip', 'all');
  assert.equal(byProcedure.length, 1);
  assert.equal(byProcedure[0].id, 'pat-marcus');

  const byStatus = filterPatients(INITIAL_DEMO_PATIENTS, '', 'needs-review');
  assert.equal(byStatus.length, 2);

  const noMatch = filterPatients(INITIAL_DEMO_PATIENTS, 'zzzz-unknown', 'all');
  assert.equal(noMatch.length, 0);
});

test('calculateClinicianStats computes consistent dashboard counts relative to reference date', () => {
  const fixedNow = new Date('2026-12-23T10:00:00.000Z');
  const demoAppointments = buildDemoAppointments(fixedNow);

  const stats = calculateClinicianStats(
    INITIAL_DEMO_PATIENTS,
    INITIAL_CHECKINS,
    demoAppointments,
    fixedNow,
  );
  assert.equal(stats.totalPatients, 6);
  assert.equal(stats.pendingCheckIns, 2);
  assert.equal(stats.reportsRequiringReview, 2);
  // 5 appointments generated (1 past, 4 future) -> only 4 upcoming
  assert.equal(demoAppointments.length, 5);
  assert.equal(stats.upcomingAppointments, 4);
});

test('isAppointmentUpcoming and getUpcomingAppointments filter past dates and sort ascending', () => {
  const refDate = new Date('2026-12-23T12:00:00.000Z');
  const appointments = [
    {
      ...INITIAL_APPOINTMENTS[0],
      id: 'past',
      scheduledAt: '2026-12-22T12:00:00.000Z',
    },
    {
      ...INITIAL_APPOINTMENTS[0],
      id: 'boundary',
      scheduledAt: '2026-12-23T12:00:00.000Z',
    },
    {
      ...INITIAL_APPOINTMENTS[0],
      id: 'later',
      scheduledAt: '2026-12-28T09:00:00.000Z',
    },
    {
      ...INITIAL_APPOINTMENTS[0],
      id: 'sooner',
      scheduledAt: '2026-12-24T09:00:00.000Z',
    },
    {
      ...INITIAL_APPOINTMENTS[0],
      id: 'invalid',
      scheduledAt: 'not-a-date',
    },
  ];

  assert.equal(isAppointmentUpcoming(appointments[0], refDate), false);
  assert.equal(isAppointmentUpcoming(appointments[1], refDate), false);
  assert.equal(isAppointmentUpcoming(appointments[2], refDate), true);
  assert.equal(isAppointmentUpcoming(appointments[4], refDate), false);

  const upcoming = getUpcomingAppointments(appointments, refDate);
  assert.deepEqual(
    upcoming.map((a) => a.id),
    ['sooner', 'later'],
  );
});

test('applyCheckInSubmission and markCheckInReviewed keep patient status and review queue in sync', () => {
  const flaggedSubmission = {
    id: 'ci-maya-new',
    patientId: 'pat-maya',
    patientName: 'Maya Lin',
    submittedAt: 'Today · 9:15 AM',
    painLevel: 8,
    mobility: 'using-aid' as const,
    woundConcerns: ['mild-redness'] as const,
    overallFeeling: 'tired-or-sore' as const,
    notes: 'More swelling this morning.',
    flaggedForReview: true,
    reviewedByClinician: false,
  };

  const afterSubmit = applyCheckInSubmission(
    INITIAL_DEMO_PATIENTS,
    INITIAL_CHECKINS,
    {
      ...flaggedSubmission,
      woundConcerns: [...flaggedSubmission.woundConcerns],
    },
    'Today, 9:15 AM',
  );

  const mayaAfterSubmit = afterSubmit.patients.find((p) => p.id === 'pat-maya');
  assert.equal(mayaAfterSubmit?.status, 'needs-review');
  assert.equal(mayaAfterSubmit?.lastPainLevel, 8);
  assert.equal(afterSubmit.checkIns[0].id, 'ci-maya-new');

  const statsAfterSubmit = calculateClinicianStats(
    afterSubmit.patients,
    afterSubmit.checkIns,
    INITIAL_APPOINTMENTS,
  );
  assert.equal(statsAfterSubmit.pendingCheckIns, 1);
  assert.equal(statsAfterSubmit.reportsRequiringReview, 3);

  const afterReview = markCheckInReviewed(
    afterSubmit.patients,
    afterSubmit.checkIns,
    'ci-maya-new',
    'Reviewed today at 9:30 AM',
  );
  const mayaAfterReview = afterReview.patients.find((p) => p.id === 'pat-maya');
  assert.equal(mayaAfterReview?.status, 'on-track');
  assert.equal(mayaAfterReview?.reviewReason, undefined);
  assert.equal(afterReview.checkIns[0].reviewedByClinician, true);
  assert.equal(afterReview.checkIns[0].reviewedAt, 'Reviewed today at 9:30 AM');

  const statsAfterReview = calculateClinicianStats(
    afterReview.patients,
    afterReview.checkIns,
    INITIAL_APPOINTMENTS,
  );
  assert.equal(statsAfterReview.reportsRequiringReview, 2);
});

test('markCheckInReviewed preserves needs-review if another open flagged check-in exists for the same patient', () => {
  const secondFlag = {
    id: 'ci-marcus-2',
    patientId: 'pat-marcus',
    patientName: 'Marcus Reid',
    submittedAt: 'Today · 10:00 AM',
    painLevel: 8,
    mobility: 'limited-movement' as const,
    woundConcerns: ['none'] as const,
    overallFeeling: 'struggling' as const,
    notes: 'Still sore.',
    flaggedForReview: true,
    reviewedByClinician: false,
  };

  const withSecond = applyCheckInSubmission(
    INITIAL_DEMO_PATIENTS,
    INITIAL_CHECKINS,
    {
      ...secondFlag,
      woundConcerns: [...secondFlag.woundConcerns],
    },
    'Today, 10:00 AM',
  );

  const afterFirstReview = markCheckInReviewed(
    withSecond.patients,
    withSecond.checkIns,
    'ci-marcus-2',
  );
  const marcus = afterFirstReview.patients.find((p) => p.id === 'pat-marcus');
  assert.equal(marcus?.status, 'needs-review');

  const unchanged = markCheckInReviewed(
    afterFirstReview.patients,
    afterFirstReview.checkIns,
    'non-existent-id',
  );
  assert.equal(unchanged.patients, afterFirstReview.patients);
  assert.equal(unchanged.checkIns, afterFirstReview.checkIns);
});

test('calculateProgressPercent clamps safely', () => {
  assert.equal(calculateProgressPercent(0, 0), 0);
  assert.equal(calculateProgressPercent(2, 5), 40);
  assert.equal(calculateProgressPercent(7, 5), 100);
});
