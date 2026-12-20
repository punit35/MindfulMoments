import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import {
  requireAuth,
  requireRole,
  verifyDoctorPatientAccess,
  logAudit,
  addJourneyEvent
} from '../middleware/auth.js';
import {
  evaluatePatientActivity,
  getEngagementSummary,
  analyzeCaregiverObservations,
  runDoctorCopilot
} from '../services/mindfulIntelligence.js';

const router = express.Router();
router.use(requireAuth, requireRole('doctor'));

function ensurePatientAccess(req, res, next) {
  const patientId = Number(req.params.patientId);
  if (!verifyDoctorPatientAccess(req.user.id, patientId)) {
    return res.status(403).json({ error: 'Access denied: patient is not assigned to you' });
  }
  req.patientId = patientId;
  next();
}

// A. Doctor Dashboard Overview
router.get('/overview', (req, res) => {
  const docId = req.user.id;
  const authorizedPatients = db.prepare(`
    SELECT p.*, dpa.is_primary
    FROM patients p
    JOIN doctor_patient_access dpa ON dpa.patient_id = p.id
    WHERE dpa.doctor_user_id = ?
    ORDER BY p.full_name ASC
  `).all(docId);

  const patientIds = authorizedPatients.map((p) => p.id);
  if (patientIds.length === 0) {
    return res.json({
      stats: { totalPatients: 0, activeCarePlans: 0, reviewsDue: 0, openAlerts: 0 },
      patients: [],
      reviewAlerts: [],
      recentCompletedPlans: [],
      missedActivityPatients: [],
      recentAiObservations: [],
      upcomingAppointments: [],
      recentActivity: []
    });
  }

  const placeholders = patientIds.map(() => '?').join(',');
  const activeCarePlans = db.prepare(`SELECT COUNT(*) AS c FROM care_plans WHERE patient_id IN (${placeholders}) AND status = 'active'`).get(...patientIds).c;
  const openAlerts = db.prepare(`SELECT COUNT(*) AS c FROM patient_alerts WHERE patient_id IN (${placeholders}) AND is_resolved = 0`).get(...patientIds).c;
  const reviewsDue = db.prepare(`SELECT COUNT(*) AS c FROM ai_recommendations WHERE patient_id IN (${placeholders}) AND status = 'pending'`).get(...patientIds).c;

  const patientsNeedingReview = db.prepare(`
    SELECT DISTINCT p.id, p.full_name, p.patient_code, pa.title AS alert_title, pa.severity, pa.created_at
    FROM patient_alerts pa
    JOIN patients p ON p.id = pa.patient_id
    WHERE pa.patient_id IN (${placeholders}) AND pa.is_resolved = 0
    ORDER BY datetime(pa.created_at) DESC
  `).all(...patientIds);

  const recentCompletedPlans = db.prepare(`
    SELECT cp.*, p.full_name, p.patient_code
    FROM care_plans cp
    JOIN patients p ON p.id = cp.patient_id
    WHERE cp.patient_id IN (${placeholders}) AND cp.status = 'completed'
    ORDER BY datetime(cp.updated_at) DESC LIMIT 5
  `).all(...patientIds);

  const missedActivityPatients = db.prepare(`
    SELECT p.id, p.full_name, p.patient_code, COUNT(*) AS skipped_count, MAX(gs.played_at) AS last_skipped
    FROM game_sessions gs
    JOIN patients p ON p.id = gs.patient_id
    WHERE gs.patient_id IN (${placeholders}) AND gs.skipped = 1
    GROUP BY p.id
    ORDER BY skipped_count DESC
  `).all(...patientIds);

  const recentAiObservations = db.prepare(`
    SELECT ar.*, p.full_name, p.patient_code
    FROM ai_recommendations ar
    JOIN patients p ON p.id = ar.patient_id
    WHERE ar.patient_id IN (${placeholders})
    ORDER BY datetime(ar.created_at) DESC LIMIT 8
  `).all(...patientIds);

  const upcomingAppointments = db.prepare(`
    SELECT fa.*, p.full_name, p.patient_code
    FROM follow_up_appointments fa
    JOIN patients p ON p.id = fa.patient_id
    WHERE fa.patient_id IN (${placeholders}) AND fa.status IN ('scheduled', 'requested')
    ORDER BY datetime(fa.scheduled_for) ASC LIMIT 8
  `).all(...patientIds);

  const recentActivity = db.prepare(`
    SELECT gs.*, p.full_name, p.patient_code
    FROM game_sessions gs
    JOIN patients p ON p.id = gs.patient_id
    WHERE gs.patient_id IN (${placeholders})
    ORDER BY datetime(gs.played_at) DESC LIMIT 10
  `).all(...patientIds);

  res.json({
    stats: {
      totalPatients: authorizedPatients.length,
      activeCarePlans,
      reviewsDue,
      openAlerts
    },
    patients: authorizedPatients,
    patientsNeedingReview,
    recentCompletedPlans,
    missedActivityPatients,
    recentAiObservations,
    upcomingAppointments,
    recentActivity
  });
});

// B. Patient Management (authorized patients list + search)
router.get('/patients', (req, res) => {
  const search = (req.query.search || '').trim().toLowerCase();
  let rows = db.prepare(`
    SELECT p.*, dpa.is_primary,
      (SELECT status FROM care_plans cp WHERE cp.patient_id = p.id ORDER BY id DESC LIMIT 1) AS latest_plan_status,
      (SELECT title FROM care_plans cp WHERE cp.patient_id = p.id ORDER BY id DESC LIMIT 1) AS latest_plan_title,
      (SELECT COUNT(*) FROM patient_alerts pa WHERE pa.patient_id = p.id AND pa.is_resolved = 0) AS open_alerts
    FROM patients p
    JOIN doctor_patient_access dpa ON dpa.patient_id = p.id
    WHERE dpa.doctor_user_id = ?
    ORDER BY p.full_name ASC
  `).all(req.user.id);

  if (search) {
    rows = rows.filter(
      (r) => r.full_name.toLowerCase().includes(search) || r.patient_code.toLowerCase().includes(search)
    );
  }
  res.json({ patients: rows });
});

// Add new patient (creates user + patient + grants doctor access + garden)
router.post('/patients', (req, res) => {
  const { full_name, email, age, gender, preferred_language, medical_background, initial_assessment, emergency_contact } = req.body || {};
  if (!full_name || !age) {
    return res.status(400).json({ error: 'Patient full name and age are required' });
  }
  const safeEmail = (email || `${full_name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}.${Date.now()}@mindful.care`).trim();
  const exists = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(safeEmail);
  if (exists) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const hash = bcrypt.hashSync('Password123!', 10);
  const uRes = db.prepare(`
    INSERT INTO users (email, password_hash, name, role, status, department, preferred_language)
    VALUES (?, ?, ?, 'patient', 'active', 'Patient Care', ?)
  `).run(safeEmail, hash, full_name.trim(), preferred_language || 'English');

  const patientCode = `MM-${1100 + Number(uRes.lastInsertRowid)}`;
  const pRes = db.prepare(`
    INSERT INTO patients (user_id, patient_code, full_name, age, gender, preferred_language, medical_background, initial_assessment, emergency_contact, accessibility_prefs)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uRes.lastInsertRowid,
    patientCode,
    full_name.trim(),
    Number(age),
    gender || 'Unspecified',
    preferred_language || 'English',
    medical_background || '',
    initial_assessment || '',
    emergency_contact || '',
    JSON.stringify({ language: preferred_language || 'English', largeText: true })
  );

  const patientId = pRes.lastInsertRowid;
  db.prepare('INSERT INTO doctor_patient_access (doctor_user_id, patient_id, is_primary) VALUES (?, ?, 1)').run(req.user.id, patientId);
  db.prepare('INSERT INTO virtual_garden (patient_id) VALUES (?)').run(patientId);
  addJourneyEvent(patientId, 'profile_created', 'Patient Profile Created', `Profile created by ${req.user.name}.`, req.user.name);
  logAudit(req.user.id, 'doctor', 'PATIENT_CREATED', 'patient', patientId, `Created patient ${patientCode}`);

  const created = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
  res.status(201).json({ patient: created, loginEmail: safeEmail, defaultPassword: 'Password123!' });
});

// Edit patient profile
router.put('/patients/:patientId', ensurePatientAccess, (req, res) => {
  const { full_name, age, gender, preferred_language, medical_background, initial_assessment, emergency_contact } = req.body || {};
  db.prepare(`
    UPDATE patients
    SET full_name = COALESCE(?, full_name),
        age = COALESCE(?, age),
        gender = COALESCE(?, gender),
        preferred_language = COALESCE(?, preferred_language),
        medical_background = COALESCE(?, medical_background),
        initial_assessment = COALESCE(?, initial_assessment),
        emergency_contact = COALESCE(?, emergency_contact)
    WHERE id = ?
  `).run(full_name, age ? Number(age) : null, gender, preferred_language, medical_background, initial_assessment, emergency_contact, req.patientId);

  logAudit(req.user.id, 'doctor', 'PATIENT_UPDATED', 'patient', req.patientId, 'Updated patient profile');
  res.json({ patient: db.prepare('SELECT * FROM patients WHERE id = ?').get(req.patientId) });
});

// Full Individual Patient Workspace (all 9 sections!)
router.get('/patients/:patientId', ensurePatientAccess, (req, res) => {
  const pid = req.patientId;
  evaluatePatientActivity(pid);

  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(pid);
  const caregivers = db.prepare(`
    SELECT ca.*, u.name, u.email, u.phone
    FROM caregiver_access ca
    JOIN users u ON u.id = ca.caregiver_user_id
    WHERE ca.patient_id = ?
  `).all(pid);

  const cognitiveMetrics = db.prepare('SELECT * FROM cognitive_metrics WHERE patient_id = ?').all(pid);
  const gameSessions = db.prepare('SELECT * FROM game_sessions WHERE patient_id = ? ORDER BY datetime(played_at) DESC').all(pid);
  const aiRecommendations = db.prepare('SELECT * FROM ai_recommendations WHERE patient_id = ? ORDER BY datetime(created_at) DESC').all(pid);
  const carePlans = db.prepare('SELECT * FROM care_plans WHERE patient_id = ? ORDER BY version DESC, id DESC').all(pid);
  for (const plan of carePlans) {
    plan.games = db.prepare('SELECT * FROM care_plan_games WHERE care_plan_id = ?').all(plan.id);
    plan.history = db.prepare('SELECT * FROM care_plan_history WHERE care_plan_id = ? ORDER BY version DESC').all(plan.id);
  }
  const doctorNotes = db.prepare(`
    SELECT dn.*, u.name AS doctor_name
    FROM doctor_notes dn
    JOIN users u ON u.id = dn.doctor_user_id
    WHERE dn.patient_id = ?
    ORDER BY datetime(dn.created_at) DESC
  `).all(pid);
  const followups = db.prepare(`
    SELECT fa.*, u.name AS doctor_name
    FROM follow_up_appointments fa
    JOIN users u ON u.id = fa.doctor_user_id
    WHERE fa.patient_id = ?
    ORDER BY datetime(fa.scheduled_for) DESC
  `).all(pid);
  const journey = db.prepare('SELECT * FROM patient_journey_events WHERE patient_id = ? ORDER BY datetime(created_at) DESC, id DESC').all(pid);
  const alerts = db.prepare('SELECT * FROM patient_alerts WHERE patient_id = ? ORDER BY is_resolved ASC, datetime(created_at) DESC').all(pid);
  const garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(pid);
  const memoryItems = db.prepare('SELECT * FROM memory_items WHERE patient_id = ? ORDER BY datetime(created_at) DESC').all(pid);

  const caregiverAnalysis = analyzeCaregiverObservations(pid);
  const engagement = getEngagementSummary(pid);

  logAudit(req.user.id, 'doctor', 'PATIENT_RECORD_VIEWED', 'patient', pid, `Opened workspace for ${patient.patient_code}`);

  res.json({
    patient,
    caregivers,
    cognitiveMetrics,
    gameSessions,
    aiRecommendations,
    carePlans,
    doctorNotes,
    followups,
    journey,
    alerts,
    garden,
    memoryItems,
    caregiverAnalysis,
    engagement
  });
});

// D & E. Review AI recommendation (accept / reject / modify / add to care plan)
router.post('/patients/:patientId/recommendations/:recId/review', ensurePatientAccess, (req, res) => {
  const { status, doctor_reason, addToCarePlan, modified_action } = req.body || {};
  if (!['accepted', 'rejected', 'modified'].includes(status)) {
    return res.status(400).json({ error: 'Invalid recommendation status' });
  }
  const rec = db.prepare('SELECT * FROM ai_recommendations WHERE id = ? AND patient_id = ?').get(req.params.recId, req.patientId);
  if (!rec) {
    return res.status(404).json({ error: 'Recommendation not found' });
  }

  db.prepare(`
    UPDATE ai_recommendations
    SET status = ?, doctor_reason = ?, reviewed_at = datetime('now'),
        suggested_action_json = COALESCE(?, suggested_action_json)
    WHERE id = ?
  `).run(status, doctor_reason || '', modified_action ? JSON.stringify(modified_action) : null, rec.id);

  if ((status === 'accepted' || status === 'modified') && addToCarePlan) {
    const activePlan = db.prepare(`SELECT * FROM care_plans WHERE patient_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`).get(req.patientId);
    if (activePlan) {
      const actionObj = modified_action || JSON.parse(rec.suggested_action_json || '{}');
      if (actionObj.game_key && actionObj.duration_min) {
        db.prepare(`
          UPDATE care_plan_games
          SET difficulty = COALESCE(?, difficulty), duration_min = COALESCE(?, duration_min)
          WHERE care_plan_id = ? AND game_key = ?
        `).run(actionObj.difficulty || null, actionObj.duration_min || null, activePlan.id, actionObj.game_key);
      }
      if (actionObj.instruction_addition) {
        db.prepare(`UPDATE care_plans SET instructions = instructions || ' ' || ?, updated_at = datetime('now') WHERE id = ?`)
          .run(actionObj.instruction_addition, activePlan.id);
      }
    }
  }

  // Resolve matching open alert if accepted/rejected
  db.prepare(`UPDATE patient_alerts SET is_resolved = 1, resolved_by_user_id = ? WHERE patient_id = ? AND is_resolved = 0`)
    .run(req.user.id, req.patientId);

  addJourneyEvent(
    req.patientId,
    'doctor_review',
    `Doctor ${status} AI Recommendation`,
    `${rec.title} — Reason: ${doctor_reason || 'Reviewed by clinician.'}`,
    req.user.name
  );
  logAudit(req.user.id, 'doctor', 'AI_RECOMMENDATION_REVIEWED', 'ai_recommendation', rec.id, `${status}: ${doctor_reason || ''}`);

  res.json({ success: true });
});

// F. AI Doctor Copilot
router.post('/patients/:patientId/copilot', ensurePatientAccess, (req, res) => {
  const { question } = req.body || {};
  if (!question) {
    return res.status(400).json({ error: 'Question is required' });
  }
  const result = runDoctorCopilot(req.patientId, question);
  logAudit(req.user.id, 'doctor', 'AI_COPILOT_QUERY', 'patient', req.patientId, question.slice(0, 100));
  res.json(result);
});

// G. Personalized Care Plan Creator
router.post('/patients/:patientId/care-plans', ensurePatientAccess, (req, res) => {
  const { title, duration_days, instructions, games } = req.body || {};
  if (!title || !Array.isArray(games) || games.length === 0) {
    return res.status(400).json({ error: 'Plan title and at least one activity are required' });
  }

  // Complete any previous active plan cleanly
  db.prepare(`UPDATE care_plans SET status = 'completed', updated_at = datetime('now') WHERE patient_id = ? AND status = 'active'`).run(req.patientId);

  const days = Number(duration_days) || 14;
  const startDate = new Date().toISOString().slice(0, 10);
  const endDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const maxVer = db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM care_plans WHERE patient_id = ?').get(req.patientId).v;
  const nextVer = maxVer + 1;

  const cpRes = db.prepare(`
    INSERT INTO care_plans (patient_id, doctor_user_id, title, status, duration_days, start_date, end_date, instructions, version)
    VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)
  `).run(req.patientId, req.user.id, title.trim(), days, startDate, endDate, instructions || '', nextVer);

  const carePlanId = cpRes.lastInsertRowid;
  const insertGame = db.prepare(`
    INSERT INTO care_plan_games (care_plan_id, game_key, game_title, cognitive_domain, difficulty, duration_min, repetitions, daily_frequency, is_optional, custom_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const g of games) {
    insertGame.run(
      carePlanId,
      g.game_key,
      g.game_title,
      g.cognitive_domain,
      g.difficulty || 'gentle',
      Number(g.duration_min) || 5,
      Number(g.repetitions) || 1,
      Number(g.daily_frequency) || 1,
      g.is_optional ? 1 : 0,
      g.custom_notes || ''
    );
  }

  db.prepare(`
    INSERT INTO care_plan_history (care_plan_id, version, changed_by_user_id, change_summary, snapshot_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(carePlanId, nextVer, req.user.id, `Published new ${days}-day care plan: ${title}`, JSON.stringify({ title, duration_days: days, games, instructions }));

  addJourneyEvent(req.patientId, 'care_plan', `Care Plan Published (v${nextVer})`, `${title} (${games.length} activities) assigned by ${req.user.name}.`, req.user.name);
  logAudit(req.user.id, 'doctor', 'CARE_PLAN_PUBLISHED', 'care_plan', carePlanId, `Created care plan v${nextVer} for patient ${req.patientId}`);

  // Notify linked caregivers
  const caregivers = db.prepare(`SELECT caregiver_user_id FROM caregiver_access WHERE patient_id = ? AND consent_status = 'approved'`).all(req.patientId);
  for (const cg of caregivers) {
    db.prepare(`INSERT INTO notifications (user_id, patient_id, title, message, type) VALUES (?, ?, ?, ?, 'care_plan')`)
      .run(cg.caregiver_user_id, req.patientId, 'New Care Plan Published', `${req.user.name} published "${title}" (${days} days).`, );
  }

  res.status(201).json({ carePlanId, version: nextVer });
});

// Care plan lifecycle (edit / pause / resume / end)
router.patch('/patients/:patientId/care-plans/:planId', ensurePatientAccess, (req, res) => {
  const { status, instructions, title, duration_days } = req.body || {};
  const plan = db.prepare('SELECT * FROM care_plans WHERE id = ? AND patient_id = ?').get(req.params.planId, req.patientId);
  if (!plan) return res.status(404).json({ error: 'Care plan not found' });

  if (status && !['active', 'paused', 'completed', 'ended'].includes(status)) {
    return res.status(400).json({ error: 'Invalid care plan status' });
  }

  const nextVer = plan.version + 1;
  db.prepare(`
    UPDATE care_plans
    SET status = COALESCE(?, status),
        instructions = COALESCE(?, instructions),
        title = COALESCE(?, title),
        duration_days = COALESCE(?, duration_days),
        version = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(status || null, instructions ?? null, title || null, duration_days ? Number(duration_days) : null, nextVer, plan.id);

  db.prepare(`
    INSERT INTO care_plan_history (care_plan_id, version, changed_by_user_id, change_summary, snapshot_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(plan.id, nextVer, req.user.id, `Updated plan (${status || 'details updated'})`, JSON.stringify({ status: status || plan.status, instructions: instructions ?? plan.instructions }));

  addJourneyEvent(req.patientId, 'care_plan', `Care Plan Updated (${status || 'edited'})`, `${plan.title} updated to v${nextVer}.`, req.user.name);
  logAudit(req.user.id, 'doctor', 'CARE_PLAN_UPDATED', 'care_plan', plan.id, `Status=${status || plan.status}, v${nextVer}`);

  res.json({ success: true, version: nextVer });
});

// Doctor Notes
router.post('/patients/:patientId/notes', ensurePatientAccess, (req, res) => {
  const { content, note_type } = req.body || {};
  if (!content) return res.status(400).json({ error: 'Note content required' });
  const r = db.prepare(`INSERT INTO doctor_notes (patient_id, doctor_user_id, note_type, content) VALUES (?, ?, ?, ?)`)
    .run(req.patientId, req.user.id, note_type || 'review', content.trim());
  addJourneyEvent(req.patientId, 'doctor_note', 'Doctor Review Note Added', content.trim().slice(0, 140), req.user.name);
  logAudit(req.user.id, 'doctor', 'DOCTOR_NOTE_ADDED', 'doctor_note', r.lastInsertRowid, 'Added medical review note');
  res.status(201).json({ id: r.lastInsertRowid });
});

// Caregiver Observation Review reply
router.post('/patients/:patientId/observations/:obsId/review', ensurePatientAccess, (req, res) => {
  const { doctor_response } = req.body || {};
  db.prepare(`UPDATE caregiver_observations SET reviewed_by_doctor = 1, doctor_response = ? WHERE id = ? AND patient_id = ?`)
    .run(doctor_response || 'Reviewed by doctor.', req.params.obsId, req.patientId);
  addJourneyEvent(req.patientId, 'observation_review', 'Caregiver Observation Reviewed', doctor_response || 'Doctor reviewed caregiver report.', req.user.name);
  res.json({ success: true });
});

// Approve / Reject pending Memory Lane items
router.patch('/patients/:patientId/memories/:memoryId', ensurePatientAccess, (req, res) => {
  const { status } = req.body || {};
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected' });
  }
  db.prepare('UPDATE memory_items SET status = ? WHERE id = ? AND patient_id = ?').run(status, req.params.memoryId, req.patientId);
  addJourneyEvent(req.patientId, 'memory_review', `Memory Lane Item ${status}`, `Doctor ${status} a family memory submission.`, req.user.name);
  res.json({ success: true });
});

// Schedule or update follow-up
router.post('/patients/:patientId/followups', ensurePatientAccess, (req, res) => {
  const { scheduled_for, reason, notes } = req.body || {};
  if (!scheduled_for || !reason) return res.status(400).json({ error: 'Date/time and reason required' });
  const r = db.prepare(`
    INSERT INTO follow_up_appointments (patient_id, doctor_user_id, scheduled_for, reason, status, notes)
    VALUES (?, ?, ?, ?, 'scheduled', ?)
  `).run(req.patientId, req.user.id, scheduled_for, reason, notes || '');

  addJourneyEvent(req.patientId, 'follow_up', 'Follow-up Scheduled', `${reason} on ${scheduled_for.slice(0, 10)}.`, req.user.name);
  logAudit(req.user.id, 'doctor', 'FOLLOWUP_SCHEDULED', 'follow_up', r.lastInsertRowid, reason);

  const caregivers = db.prepare(`SELECT caregiver_user_id FROM caregiver_access WHERE patient_id = ? AND consent_status = 'approved'`).all(req.patientId);
  for (const cg of caregivers) {
    db.prepare(`INSERT INTO notifications (user_id, patient_id, title, message, type) VALUES (?, ?, ?, ?, 'appointment')`)
      .run(cg.caregiver_user_id, req.patientId, 'Follow-up Scheduled', `${req.user.name} scheduled a review: ${reason} (${scheduled_for.slice(0, 10)}).`);
  }
  res.status(201).json({ id: r.lastInsertRowid });
});

router.patch('/patients/:patientId/followups/:followupId', ensurePatientAccess, (req, res) => {
  const { status, notes } = req.body || {};
  db.prepare(`UPDATE follow_up_appointments SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ? AND patient_id = ?`)
    .run(status || null, notes ?? null, req.params.followupId, req.patientId);
  res.json({ success: true });
});

export default router;
