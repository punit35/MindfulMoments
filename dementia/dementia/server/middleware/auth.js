import jwt from 'jsonwebtoken';
import { db } from '../db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'mindful-moments-dev-secret-2026';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, email, name, role, status, department, preferred_language FROM users WHERE id = ?').get(decoded.id);
    if (!user || user.status !== 'active') {
      return res.status(403).json({ error: 'Account is inactive or pending approval' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient portal permissions' });
    }
    next();
  };
}

export function verifyDoctorPatientAccess(doctorUserId, patientId) {
  const row = db.prepare('SELECT id FROM doctor_patient_access WHERE doctor_user_id = ? AND patient_id = ?').get(doctorUserId, patientId);
  return Boolean(row);
}

export function verifyCaregiverPatientAccess(caregiverUserId, patientId) {
  const row = db.prepare(`
    SELECT id FROM caregiver_access
    WHERE caregiver_user_id = ? AND patient_id = ? AND consent_status = 'approved'
  `).get(caregiverUserId, patientId);
  return Boolean(row);
}

export function getPatientByUserId(userId) {
  return db.prepare('SELECT * FROM patients WHERE user_id = ?').get(userId);
}

export function logAudit(actorUserId, actorRole, action, targetType, targetId = '', details = '') {
  db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(actorUserId, actorRole, action, targetType, String(targetId), details);
}

export function addJourneyEvent(patientId, eventType, title, description, actorName = 'System') {
  db.prepare(`
    INSERT INTO patient_journey_events (patient_id, event_type, title, description, actor_name)
    VALUES (?, ?, ?, ?, ?)
  `).run(patientId, eventType, title, description, actorName);
}
