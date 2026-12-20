import express from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, getPatientByUserId, logAudit, addJourneyEvent } from '../middleware/auth.js';
import { evaluatePatientActivity, ensureMemoryActivities, runPatientCompanion } from '../services/mindfulIntelligence.js';

const router = express.Router();
router.use(requireAuth, requireRole('patient'));

const FLOWER_MILESTONES = [
  { points: 10, name: 'Marigold' },
  { points: 25, name: 'Hibiscus' },
  { points: 40, name: 'Jasmine' },
  { points: 55, name: 'Lotus' },
  { points: 75, name: 'Rose' },
  { points: 100, name: 'Sunflower' }
];

const DECORATION_MILESTONES = [
  { days: 1, name: 'Stone Path' },
  { days: 5, name: 'Birdbath' },
  { days: 10, name: 'Wooden Bench' },
  { days: 15, name: 'Clay Lantern' },
  { days: 21, name: 'Koi Pond' }
];

function getStageName(points) {
  if (points >= 90) return 'Radiant Sanctuary';
  if (points >= 60) return 'Sunlit Sanctuary';
  if (points >= 35) return 'Blooming Courtyard';
  if (points >= 15) return 'Sprouting Terrace';
  return 'Seedling Patch';
}

router.get('/home', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

  const activePlan = db.prepare(`
    SELECT cp.*, u.name AS doctor_name
    FROM care_plans cp
    JOIN users u ON u.id = cp.doctor_user_id
    WHERE cp.patient_id = ? AND cp.status = 'active'
    ORDER BY id DESC LIMIT 1
  `).get(patient.id);

  const assignedGames = activePlan
    ? db.prepare('SELECT * FROM care_plan_games WHERE care_plan_id = ? ORDER BY is_optional ASC, id ASC').all(activePlan.id)
    : [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const completedTodayKeys = db.prepare(`
    SELECT DISTINCT game_key FROM game_sessions
    WHERE patient_id = ? AND completed = 1 AND date(played_at) = ?
  `).all(patient.id, todayStr).map((r) => r.game_key);

  const garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patient.id);
  const reminders = db.prepare('SELECT * FROM routine_reminders WHERE patient_id = ? ORDER BY id ASC').all(patient.id);
  const upcomingAppointments = db.prepare(`
    SELECT fa.id, fa.scheduled_for, fa.reason, fa.status, u.name AS doctor_name
    FROM follow_up_appointments fa
    JOIN users u ON u.id = fa.doctor_user_id
    WHERE fa.patient_id = ? AND fa.status = 'scheduled'
    ORDER BY datetime(fa.scheduled_for) ASC LIMIT 3
  `).all(patient.id);

  // Simplified, encouraging activity history (never distressing clinical scores)
  const recentCompleted = db.prepare(`
    SELECT id, game_key, cognitive_domain, duration_sec, played_at
    FROM game_sessions
    WHERE patient_id = ? AND completed = 1
    ORDER BY datetime(played_at) DESC LIMIT 10
  `).all(patient.id);

  res.json({
    patient: {
      id: patient.id,
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      preferred_language: patient.preferred_language,
      accessibility_prefs: JSON.parse(patient.accessibility_prefs || '{}')
    },
    activePlan,
    assignedGames: assignedGames.map((g) => ({
      ...g,
      completedToday: completedTodayKeys.includes(g.game_key)
    })),
    garden: garden
      ? {
          ...garden,
          unlocked_flowers: JSON.parse(garden.unlocked_flowers_json || '[]'),
          unlocked_decorations: JSON.parse(garden.unlocked_decorations_json || '[]')
        }
      : null,
    reminders,
    upcomingAppointments,
    recentCompleted
  });
});

// Record completed or skipped cognitive game session
router.post('/games/session', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

  const {
    game_key,
    cognitive_domain,
    difficulty,
    score,
    accuracy,
    avg_response_ms,
    mistakes,
    hints_used,
    completed,
    skipped,
    duration_sec,
    fatigue_level,
    details
  } = req.body || {};

  if (!game_key || !cognitive_domain) {
    return res.status(400).json({ error: 'game_key and cognitive_domain are required' });
  }

  const activePlan = db.prepare(`SELECT id FROM care_plans WHERE patient_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`).get(patient.id);

  const sessionRes = db.prepare(`
    INSERT INTO game_sessions (
      patient_id, care_plan_id, game_key, cognitive_domain, difficulty,
      score, accuracy, avg_response_ms, mistakes, hints_used,
      completed, skipped, duration_sec, fatigue_level, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    patient.id,
    activePlan ? activePlan.id : null,
    game_key,
    cognitive_domain,
    difficulty || 'gentle',
    Number(score) || 0,
    Number(accuracy) || 0,
    Number(avg_response_ms) || 2000,
    Number(mistakes) || 0,
    Number(hints_used) || 0,
    completed === false ? 0 : 1,
    skipped ? 1 : 0,
    Number(duration_sec) || 60,
    fatigue_level || 'comfortable',
    JSON.stringify(details || {})
  );

  // Reward Virtual Garden gently (never penalize missed days)
  let gardenReward = null;
  if (completed !== false && !skipped) {
    let garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patient.id);
    if (!garden) {
      db.prepare('INSERT INTO virtual_garden (patient_id) VALUES (?)').run(patient.id);
      garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patient.id);
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const isNewDay = garden.last_active_date !== todayStr;
    const newActiveDays = isNewDay ? garden.active_days + 1 : garden.active_days;
    const newDrops = garden.water_drops + 2;
    const newPoints = garden.growth_points + 6;
    const flowers = new Set(JSON.parse(garden.unlocked_flowers_json || '["Marigold"]'));
    for (const fm of FLOWER_MILESTONES) {
      if (newPoints >= fm.points) flowers.add(fm.name);
    }
    const decors = new Set(JSON.parse(garden.unlocked_decorations_json || '["Stone Path"]'));
    for (const dm of DECORATION_MILESTONES) {
      if (newActiveDays >= dm.days) decors.add(dm.name);
    }
    const newStage = getStageName(newPoints);

    db.prepare(`
      UPDATE virtual_garden
      SET water_drops = ?, growth_points = ?, stage = ?, unlocked_flowers_json = ?, unlocked_decorations_json = ?, active_days = ?, last_active_date = ?
      WHERE patient_id = ?
    `).run(newDrops, newPoints, newStage, JSON.stringify([...flowers]), JSON.stringify([...decors]), newActiveDays, todayStr, patient.id);

    gardenReward = { earnedWaterDrops: 2, earnedGrowthPoints: 6, newStage };
    addJourneyEvent(patient.id, 'game_completed', `Completed ${game_key.replace(/_/g, ' ')}`, `Finished session (${Math.round(Number(accuracy) || 0)}% accuracy, felt ${fatigue_level || 'comfortable'}).`, patient.full_name);
  }

  // Trigger central Mindful Intelligence re-evaluation
  evaluatePatientActivity(patient.id);
  logAudit(req.user.id, 'patient', 'GAME_SESSION_RECORDED', 'game_session', sessionRes.lastInsertRowid, `${game_key} completed=${completed !== false}`);

  res.status(201).json({ sessionId: sessionRes.lastInsertRowid, gardenReward });
});

router.post('/garden/water', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patient.id);
  if (!garden || garden.water_drops < 1) {
    return res.status(400).json({ error: 'Complete an activity to collect more water drops!' });
  }
  const newDrops = garden.water_drops - 1;
  const newPoints = garden.growth_points + 4;
  const flowers = new Set(JSON.parse(garden.unlocked_flowers_json || '["Marigold"]'));
  for (const fm of FLOWER_MILESTONES) {
    if (newPoints >= fm.points) flowers.add(fm.name);
  }
  const newStage = getStageName(newPoints);
  db.prepare(`
    UPDATE virtual_garden SET water_drops = ?, growth_points = ?, stage = ?, unlocked_flowers_json = ? WHERE patient_id = ?
  `).run(newDrops, newPoints, newStage, JSON.stringify([...flowers]), patient.id);

  const updated = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patient.id);
  res.json({
    garden: {
      ...updated,
      unlocked_flowers: JSON.parse(updated.unlocked_flowers_json),
      unlocked_decorations: JSON.parse(updated.unlocked_decorations_json)
    }
  });
});

router.get('/memory-lane', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const approvedMemories = db.prepare(`
    SELECT mi.*, u.name AS added_by_name
    FROM memory_items mi
    JOIN users u ON u.id = mi.uploaded_by_user_id
    WHERE mi.patient_id = ? AND mi.status = 'approved'
    ORDER BY datetime(mi.created_at) DESC
  `).all(patient.id);

  const pendingMemories = db.prepare(`
    SELECT mi.*, u.name AS added_by_name
    FROM memory_items mi
    JOIN users u ON u.id = mi.uploaded_by_user_id
    WHERE mi.patient_id = ? AND mi.status = 'pending'
    ORDER BY datetime(mi.created_at) DESC
  `).all(patient.id);

  const activities = ensureMemoryActivities(patient.id).map((a) => ({
    ...a,
    options: JSON.parse(a.options_json || '[]')
  }));

  res.json({ approvedMemories, pendingMemories, activities });
});

router.patch('/memories/:memoryId', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const { status } = req.body || {};
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  db.prepare('UPDATE memory_items SET status = ? WHERE id = ? AND patient_id = ?').run(status, req.params.memoryId, patient.id);
  res.json({ success: true });
});

router.patch('/routines/:reminderId/toggle', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const rem = db.prepare('SELECT * FROM routine_reminders WHERE id = ? AND patient_id = ?').get(req.params.reminderId, patient.id);
  if (!rem) return res.status(404).json({ error: 'Reminder not found' });
  const nextVal = rem.completed_today ? 0 : 1;
  db.prepare('UPDATE routine_reminders SET completed_today = ? WHERE id = ?').run(nextVal, rem.id);
  res.json({ completed_today: nextVal });
});

router.put('/accessibility', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const prefs = req.body || {};
  const lang = prefs.language || patient.preferred_language;
  db.prepare('UPDATE patients SET preferred_language = ?, accessibility_prefs = ? WHERE id = ?')
    .run(lang, JSON.stringify(prefs), patient.id);
  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(lang, req.user.id);
  res.json({ accessibility_prefs: prefs, preferred_language: lang });
});

router.post('/companion', (req, res) => {
  const patient = getPatientByUserId(req.user.id);
  const { question } = req.body || {};
  if (!question) return res.status(400).json({ error: 'Please ask a question' });
  const response = runPatientCompanion(patient.id, question);
  res.json(response);
});

export default router;
