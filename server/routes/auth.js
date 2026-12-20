import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, requireAuth, logAudit } from '../middleware/auth.js';

const router = express.Router();

// Demo profiles for instant portal exploration
router.get('/demo-accounts', (_req, res) => {
  const users = db.prepare(`
    SELECT id, email, name, role, status, department, preferred_language
    FROM users
    WHERE status = 'active'
    ORDER BY CASE role WHEN 'doctor' THEN 1 WHEN 'patient' THEN 2 WHEN 'caregiver' THEN 3 ELSE 4 END, id ASC
  `).all();
  res.json({ accounts: users });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email.trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (user.status === 'pending') {
    return res.status(403).json({ error: 'Account is pending hospital administrator approval' });
  }
  if (user.status === 'deactivated') {
    return res.status(403).json({ error: 'Account has been deactivated' });
  }
  const token = signToken(user);
  logAudit(user.id, user.role, 'USER_LOGIN', 'user', user.id, `Logged into ${user.role} portal`);
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      preferred_language: user.preferred_language
    }
  });
});

// Quick demo login by userId (for local demo portal switching)
router.post('/demo-login', (req, res) => {
  const { userId } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND status = ?').get(userId, 'active');
  if (!user) {
    return res.status(404).json({ error: 'Active demo account not found' });
  }
  const token = signToken(user);
  logAudit(user.id, user.role, 'DEMO_PORTAL_LOGIN', 'user', user.id, `Entered ${user.role} portal`);
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      preferred_language: user.preferred_language
    }
  });
});

router.post('/register', (req, res) => {
  const { name, email, password, role, department, preferred_language } = req.body || {};
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Name, email, password, and role are required' });
  }
  if (!['doctor', 'patient', 'caregiver'].includes(role)) {
    return res.status(400).json({ error: 'Self-registration is limited to doctor, patient, or caregiver' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email.trim());
  if (exists) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const status = role === 'doctor' ? 'pending' : 'active';
  const result = db.prepare(`
    INSERT INTO users (email, password_hash, name, role, status, department, preferred_language)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(email.trim(), hash, name.trim(), role, status, department || 'Memory & Cognitive Care', preferred_language || 'English');

  const userId = result.lastInsertRowid;
  if (role === 'patient') {
    const code = `MM-${1100 + Number(userId)}`;
    const pRes = db.prepare(`
      INSERT INTO patients (user_id, patient_code, full_name, age, preferred_language, accessibility_prefs)
      VALUES (?, ?, ?, 70, ?, ?)
    `).run(userId, code, name.trim(), preferred_language || 'English', JSON.stringify({ language: preferred_language || 'English' }));
    db.prepare(`INSERT INTO virtual_garden (patient_id) VALUES (?)`).run(pRes.lastInsertRowid);
  }

  logAudit(userId, role, 'USER_REGISTERED', 'user', userId, `Registered with status ${status}`);
  if (status === 'pending') {
    return res.status(201).json({ pendingApproval: true, message: 'Doctor registration submitted. Awaiting Hospital Administrator approval.' });
  }
  const user = db.prepare('SELECT id, email, name, role, department, preferred_language FROM users WHERE id = ?').get(userId);
  res.status(201).json({ token: signToken(user), user });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
