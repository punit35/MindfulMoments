import express from 'express';
import { db } from '../db.js';
import {
  requireAuth,
  requireRole,
  verifyCaregiverPatientAccess,
  logAudit,
  addJourneyEvent
} from '../middleware/auth.js';
import { analyzeCaregiverObservations } from '../services/mindfulIntelligence.js';

const router = express.Router();
router.use(requireAuth, requireRole('caregiver'));

function ensureCaregiverAccess(req, res, next) {
  const patientId = Number(req.params.patientId);
  if (!verifyCaregiverPatientAccess(req.user.id, patientId)) {
    return res.status(403).json({ error: 'Consent-verified caregiver access required for this patient' });
  }
  req.patientId = patientId;
  next();
}

router.get('/dashboard', (req, res) => {
  const linkedPatients = db.prepare(`
    SELECT p.id, p.patient_code, p.full_name, p.age, p.preferred_language, p.emergency_contact,
           ca.relationship, ca.consent_status
    FROM caregiver_access ca
    JOIN patients p ON p.id = ca.patient_id
    WHERE ca.caregiver_user_id = ? AND ca.consent_status = 'approved'
  `).all(req.user.id);

  const notifications = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 15
  `).all(req.user.id);

  if (linkedPatients.length === 0) {
    return res.json({ linkedPatients: [], selectedPatientData: null, notifications });
  }

  const targetId = Number(req.query.patientId) || linkedPatients[0].id;
  if (!verifyCaregiverPatientAccess(req.user.id, targetId)) {
    return res.status(403).json({ error: 'Access denied for requested patient' });
  }

  const activePlan = db.prepare(`
    SELECT cp.id, cp.title, cp.status, cp.duration_days, cp.start_date, cp.end_date, cp.instructions, u.name AS doctor_name
    FROM care_plans cp
    JOIN users u ON u.id = cp.doctor_user_id
    WHERE cp.patient_id = ? AND cp.status = 'active'
    ORDER BY cp.id DESC LIMIT 1
  `).get(targetId);

  const assignedGames = activePlan
    ? db.prepare('SELECT id, game_key, game_title, cognitive_domain, difficulty, duration_min, custom_notes FROM care_plan_games WHERE care_plan_id = ?').all(activePlan.id)
    : [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const doneToday = db.prepare(`SELECT DISTINCT game_key FROM game_sessions WHERE patient_id = ? AND completed = 1 AND date(played_at) = ?`).all(targetId, todayStr).map((r) => r.game_key);

  const participationStats = db.prepare(`
    SELECT
      COUNT(*) AS total_sessions,
      SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed_sessions,
      SUM(CASE WHEN skipped = 1 THEN 1 ELSE 0 END) AS skipped_sessions
    FROM game_sessions
    WHERE patient_id = ?
  `).get(targetId);

  const reminders = db.prepare('SELECT * FROM routine_reminders WHERE patient_id = ? ORDER BY id ASC').all(targetId);
  const appointments = db.prepare(`
    SELECT fa.id, fa.scheduled_for, fa.reason, fa.status, fa.notes, u.name AS doctor_name
    FROM follow_up_appointments fa
    JOIN users u ON u.id = fa.doctor_user_id
    WHERE fa.patient_id = ?
    ORDER BY datetime(fa.scheduled_for) DESC LIMIT 8
  `).all(targetId);

  const observationAnalysis = analyzeCaregiverObservations(targetId);
  const memories = db.prepare('SELECT * FROM memory_items WHERE patient_id = ? ORDER BY datetime(created_at) DESC').all(targetId);

  res.json({
    linkedPatients,
    notifications,
    selectedPatientData: {
      patient: linkedPatients.find((p) => p.id === targetId),
      activePlan,
      assignedGames: assignedGames.map((g) => ({ ...g, completedToday: doneToday.includes(g.game_key) })),
      participationStats,
      reminders,
      appointments,
      observationAnalysis,
      memories
    }
  });
});

// B. Submit Caregiver Observation
router.post('/patients/:patientId/observations', ensureCaregiverAccess, (req, res) => {
  const { category, severity, observation_text } = req.body || {};
  if (!category || !observation_text) {
    return res.status(400).json({ error: 'Category and observation text are required' });
  }
  const r = db.prepare(`
    INSERT INTO caregiver_observations (patient_id, caregiver_user_id, category, severity, observation_text)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.patientId, req.user.id, category, severity || 'mild', observation_text.trim());

  // Notify assigned doctor(s)
  const doctors = db.prepare('SELECT doctor_user_id FROM doctor_patient_access WHERE patient_id = ?').all(req.patientId);
  const patient = db.prepare('SELECT full_name FROM patients WHERE id = ?').get(req.patientId);
  for (const d of doctors) {
    db.prepare(`INSERT INTO notifications (user_id, patient_id, title, message, type) VALUES (?, ?, ?, ?, 'observation')`)
      .run(d.doctor_user_id, req.patientId, `Caregiver Note: ${patient.full_name}`, `${req.user.name} logged a ${category} observation.`);
  }

  addJourneyEvent(req.patientId, 'caregiver_observation', `Caregiver Observation (${category})`, observation_text.trim().slice(0, 140), req.user.name);
  logAudit(req.user.id, 'caregiver', 'OBSERVATION_SUBMITTED', 'caregiver_observation', r.lastInsertRowid, `Category=${category}`);

  res.status(201).json({ id: r.lastInsertRowid });
});

// D. Contribute Family Memory to Memory Lane
router.post('/patients/:patientId/memories', ensureCaregiverAccess, (req, res) => {
  const { person_name, relationship, place, story_text, photo_url, voice_note_text, event_date } = req.body || {};
  if (!person_name || !story_text) {
    return res.status(400).json({ error: 'Person name and memory story are required' });
  }

  const r = db.prepare(`
    INSERT INTO memory_items (patient_id, uploaded_by_user_id, person_name, relationship, place, story_text, photo_url, voice_note_text, event_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    req.patientId,
    req.user.id,
    person_name.trim(),
    relationship || 'Family',
    place || '',
    story_text.trim(),
    photo_url || 'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=600&q=80',
    voice_note_text || '',
    event_date || ''
  );

  addJourneyEvent(req.patientId, 'memory_added', 'Family Memory Submitted', `${req.user.name} submitted a memory for ${person_name} (awaiting approval).`, req.user.name);
  logAudit(req.user.id, 'caregiver', 'MEMORY_CONTRIBUTION', 'memory_item', r.lastInsertRowid, `Submitted memory for ${person_name}`);

  res.status(201).json({ id: r.lastInsertRowid, status: 'pending' });
});

// F. Request follow-up with doctor
router.post('/patients/:patientId/followup-request', ensureCaregiverAccess, (req, res) => {
  const { preferred_date, reason } = req.body || {};
  if (!reason) return res.status(400).json({ error: 'Please include a brief reason for the follow-up' });

  const primaryDoc = db.prepare('SELECT doctor_user_id FROM doctor_patient_access WHERE patient_id = ? ORDER BY is_primary DESC LIMIT 1').get(req.patientId);
  if (!primaryDoc) return res.status(404).json({ error: 'No assigned doctor found' });

  const scheduledFor = preferred_date || new Date(Date.now() + 3 * 86400000).toISOString();
  const r = db.prepare(`
    INSERT INTO follow_up_appointments (patient_id, doctor_user_id, scheduled_for, reason, status, notes)
    VALUES (?, ?, ?, ?, 'requested', ?)
  `).run(req.patientId, primaryDoc.doctor_user_id, scheduledFor, reason.trim(), `Requested by caregiver ${req.user.name}`);

  db.prepare(`INSERT INTO notifications (user_id, patient_id, title, message, type) VALUES (?, ?, ?, ?, 'appointment')`)
    .run(primaryDoc.doctor_user_id, req.patientId, 'Follow-up Requested by Caregiver', `${req.user.name} requested a review: ${reason.trim()}`);

  logAudit(req.user.id, 'caregiver', 'FOLLOWUP_REQUESTED', 'follow_up', r.lastInsertRowid, reason.trim());
  res.status(201).json({ id: r.lastInsertRowid });
});

router.patch('/notifications/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

export default router;
