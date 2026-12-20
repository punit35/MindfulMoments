import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { requireAuth, requireRole, logAudit, addJourneyEvent } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

// A, D, E: Hospital Admin Overview, Aggregated De-identified Analytics, Audit & Consent Oversight
// Note: Admin intentionally does NOT receive raw clinical doctor_notes or private medical_background details.
router.get('/overview', (_req, res) => {
  const totalDoctors = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'doctor' AND status = 'active'`).get().c;
  const pendingApprovals = db.prepare(`SELECT COUNT(*) AS c FROM users WHERE status = 'pending'`).get().c;
  const totalPatients = db.prepare(`SELECT COUNT(*) AS c FROM patients`).get().c;
  const activeCarePlans = db.prepare(`SELECT COUNT(*) AS c FROM care_plans WHERE status = 'active'`).get().c;
  const totalSessions = db.prepare(`SELECT COUNT(*) AS c FROM game_sessions`).get().c;
  const completedSessions = db.prepare(`SELECT COUNT(*) AS c FROM game_sessions WHERE completed = 1`).get().c;
  const totalPlans = db.prepare(`SELECT COUNT(*) AS c FROM care_plans`).get().c;
  const completedPlans = db.prepare(`SELECT COUNT(*) AS c FROM care_plans WHERE status = 'completed'`).get().c;
  const totalFollowups = db.prepare(`SELECT COUNT(*) AS c FROM follow_up_appointments`).get().c;
  const completedFollowups = db.prepare(`SELECT COUNT(*) AS c FROM follow_up_appointments WHERE status = 'completed'`).get().c;

  const doctors = db.prepare(`
    SELECT u.id, u.email, u.name, u.status, u.department, u.preferred_language, u.created_at,
      (SELECT COUNT(*) FROM doctor_patient_access dpa WHERE dpa.doctor_user_id = u.id) AS assigned_patients_count
    FROM users u
    WHERE u.role = 'doctor'
    ORDER BY CASE u.status WHEN 'pending' THEN 1 WHEN 'active' THEN 2 ELSE 3 END, u.name ASC
  `).all();

  // Patient administration metadata ONLY (no clinical doctor_notes / private medical narratives)
  const patients = db.prepare(`
    SELECT p.id, p.patient_code, p.full_name, p.age, p.gender, p.preferred_language, p.created_at
    FROM patients p
    ORDER BY p.full_name ASC
  `).all().map((p) => {
    const assignedDoctors = db.prepare(`
      SELECT u.id, u.name, u.department, dpa.is_primary
      FROM doctor_patient_access dpa
      JOIN users u ON u.id = dpa.doctor_user_id
      WHERE dpa.patient_id = ?
    `).all(p.id);
    const assignedCaregivers = db.prepare(`
      SELECT u.id, u.name, u.email, ca.relationship, ca.consent_status
      FROM caregiver_access ca
      JOIN users u ON u.id = ca.caregiver_user_id
      WHERE ca.patient_id = ?
    `).all(p.id);
    return { ...p, assignedDoctors, assignedCaregivers };
  });

  const caregivers = db.prepare(`SELECT id, name, email, status FROM users WHERE role = 'caregiver' ORDER BY name ASC`).all();

  // Aggregated de-identified analytics
  const gameUsage = db.prepare(`
    SELECT game_key, COUNT(*) AS sessions_count, SUM(completed) AS completed_count
    FROM game_sessions
    GROUP BY game_key
    ORDER BY sessions_count DESC
  `).all();

  const languageUsage = db.prepare(`
    SELECT preferred_language AS language, COUNT(*) AS patient_count
    FROM patients
    GROUP BY preferred_language
    ORDER BY patient_count DESC
  `).all();

  const auditLogs = db.prepare(`
    SELECT al.*, u.name AS actor_name, u.email AS actor_email
    FROM audit_logs al
    LEFT JOIN users u ON u.id = al.actor_user_id
    ORDER BY datetime(al.created_at) DESC, al.id DESC LIMIT 40
  `).all();

  const consentRecords = db.prepare(`
    SELECT cr.*, p.patient_code, p.full_name AS patient_name, u.name AS subject_name
    FROM consent_records cr
    JOIN patients p ON p.id = cr.patient_id
    LEFT JOIN users u ON u.id = cr.subject_user_id
    ORDER BY datetime(cr.updated_at) DESC
  `).all();

  res.json({
    stats: {
      totalDoctors,
      pendingApprovals,
      totalPatients,
      activeCarePlans,
      totalSessions,
      participationRate: totalSessions ? Math.round((completedSessions / totalSessions) * 100) : 0,
      carePlanCompletionRate: totalPlans ? Math.round((completedPlans / totalPlans) * 100) : 0,
      followupCompletionRate: totalFollowups ? Math.round((completedFollowups / totalFollowups) * 100) : 0
    },
    doctors,
    patients,
    caregivers,
    analytics: { gameUsage, languageUsage },
    auditLogs,
    consentRecords
  });
});

// B. Register Doctor
router.post('/doctors', (req, res) => {
  const { name, email, department, preferred_language } = req.body || {};
  if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });
  const exists = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email.trim());
  if (exists) return res.status(409).json({ error: 'Email already registered' });

  const hash = bcrypt.hashSync('Password123!', 10);
  const r = db.prepare(`
    INSERT INTO users (email, password_hash, name, role, status, department, preferred_language)
    VALUES (?, ?, ?, 'doctor', 'active', ?, ?)
  `).run(email.trim(), hash, name.trim(), department || 'Neurology & Cognitive Care', preferred_language || 'English');

  logAudit(req.user.id, 'admin', 'DOCTOR_REGISTERED', 'user', r.lastInsertRowid, `Registered ${name} (${department || 'Neurology'})`);
  res.status(201).json({ id: r.lastInsertRowid });
});

// B. Manage Doctor status / department
router.patch('/doctors/:userId', (req, res) => {
  const { status, department } = req.body || {};
  if (status && !['active', 'pending', 'deactivated'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  db.prepare(`
    UPDATE users
    SET status = COALESCE(?, status),
        department = COALESCE(?, department)
    WHERE id = ? AND role = 'doctor'
  `).run(status || null, department || null, req.params.userId);

  logAudit(req.user.id, 'admin', 'DOCTOR_UPDATED', 'user', req.params.userId, `status=${status || 'unchanged'}, dept=${department || 'unchanged'}`);
  res.json({ success: true });
});

// C. Register Patient & assign doctor
router.post('/patients', (req, res) => {
  const { full_name, email, age, gender, preferred_language, doctor_user_id } = req.body || {};
  if (!full_name || !age) return res.status(400).json({ error: 'Full name and age required' });

  const safeEmail = (email || `${full_name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}.${Date.now()}@mindful.care`).trim();
  const exists = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(safeEmail);
  if (exists) return res.status(409).json({ error: 'Email already exists' });

  const hash = bcrypt.hashSync('Password123!', 10);
  const uRes = db.prepare(`
    INSERT INTO users (email, password_hash, name, role, status, department, preferred_language)
    VALUES (?, ?, ?, 'patient', 'active', 'Patient Care', ?)
  `).run(safeEmail, hash, full_name.trim(), preferred_language || 'English');

  const code = `MM-${1100 + Number(uRes.lastInsertRowid)}`;
  const pRes = db.prepare(`
    INSERT INTO patients (user_id, patient_code, full_name, age, gender, preferred_language, accessibility_prefs)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uRes.lastInsertRowid, code, full_name.trim(), Number(age), gender || 'Unspecified', preferred_language || 'English', JSON.stringify({ language: preferred_language || 'English', largeText: true }));

  const pid = pRes.lastInsertRowid;
  db.prepare('INSERT INTO virtual_garden (patient_id) VALUES (?)').run(pid);
  if (doctor_user_id) {
    db.prepare('INSERT INTO doctor_patient_access (doctor_user_id, patient_id, is_primary) VALUES (?, ?, 1)').run(Number(doctor_user_id), pid);
  }
  addJourneyEvent(pid, 'profile_created', 'Hospital Patient Registration', `Patient ${code} registered via Hospital Admin Portal.`, req.user.name);
  logAudit(req.user.id, 'admin', 'PATIENT_REGISTERED', 'patient', pid, `Registered ${code}`);

  res.status(201).json({ patientId: pid, patient_code: code });
});

// C. Assign or transfer patient to doctor
router.post('/patients/:patientId/assign-doctor', (req, res) => {
  const { doctor_user_id, transfer } = req.body || {};
  const pid = Number(req.params.patientId);
  if (!doctor_user_id) return res.status(400).json({ error: 'doctor_user_id required' });

  if (transfer) {
    db.prepare('DELETE FROM doctor_patient_access WHERE patient_id = ?').run(pid);
  }
  db.prepare(`
    INSERT OR IGNORE INTO doctor_patient_access (doctor_user_id, patient_id, is_primary)
    VALUES (?, ?, 1)
  `).run(Number(doctor_user_id), pid);

  logAudit(req.user.id, 'admin', transfer ? 'PATIENT_TRANSFERRED' : 'DOCTOR_ASSIGNED', 'patient', pid, `Assigned doctor #${doctor_user_id}`);
  res.json({ success: true });
});

// C & E. Manage caregiver access & consent
router.post('/patients/:patientId/caregiver-access', (req, res) => {
  const { caregiver_user_id, relationship, consent_status } = req.body || {};
  const pid = Number(req.params.patientId);
  if (!caregiver_user_id || !['approved', 'pending', 'revoked'].includes(consent_status)) {
    return res.status(400).json({ error: 'Valid caregiver_user_id and consent_status required' });
  }

  const existing = db.prepare('SELECT id FROM caregiver_access WHERE caregiver_user_id = ? AND patient_id = ?').get(Number(caregiver_user_id), pid);
  if (existing) {
    db.prepare('UPDATE caregiver_access SET consent_status = ?, relationship = COALESCE(?, relationship) WHERE id = ?')
      .run(consent_status, relationship || null, existing.id);
  } else {
    db.prepare('INSERT INTO caregiver_access (caregiver_user_id, patient_id, relationship, consent_status, granted_by_user_id) VALUES (?, ?, ?, ?, ?)')
      .run(Number(caregiver_user_id), pid, relationship || 'Family Caregiver', consent_status, req.user.id);
  }

  db.prepare(`INSERT INTO consent_records (patient_id, subject_user_id, consent_type, status, recorded_by_user_id) VALUES (?, ?, 'Caregiver Portal Access', ?, ?)`)
    .run(pid, Number(caregiver_user_id), consent_status === 'approved' ? 'granted' : consent_status === 'revoked' ? 'withdrawn' : 'pending', req.user.id);

  logAudit(req.user.id, 'admin', 'CAREGIVER_CONSENT_UPDATED', 'patient', pid, `Caregiver #${caregiver_user_id} -> ${consent_status}`);
  res.json({ success: true });
});

export default router;
