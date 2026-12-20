import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'mindful_moments.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('doctor', 'patient', 'caregiver', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'pending', 'deactivated')),
      department TEXT DEFAULT 'Memory & Cognitive Care',
      preferred_language TEXT DEFAULT 'English',
      phone TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE,
      patient_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT DEFAULT 'Unspecified',
      preferred_language TEXT DEFAULT 'English',
      medical_background TEXT DEFAULT '',
      initial_assessment TEXT DEFAULT '',
      emergency_contact TEXT DEFAULT '',
      accessibility_prefs TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS doctor_patient_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_user_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 1,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(doctor_user_id, patient_id),
      FOREIGN KEY (doctor_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS caregiver_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caregiver_user_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'Family Member',
      consent_status TEXT NOT NULL DEFAULT 'approved' CHECK(consent_status IN ('approved', 'pending', 'revoked')),
      granted_by_user_id INTEGER,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(caregiver_user_id, patient_id),
      FOREIGN KEY (caregiver_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS care_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'completed', 'ended')),
      duration_days INTEGER NOT NULL DEFAULT 14,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      instructions TEXT DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (doctor_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS care_plan_games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      game_key TEXT NOT NULL,
      game_title TEXT NOT NULL,
      cognitive_domain TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'gentle' CHECK(difficulty IN ('gentle', 'moderate', 'challenging')),
      duration_min INTEGER NOT NULL DEFAULT 5,
      repetitions INTEGER NOT NULL DEFAULT 1,
      daily_frequency INTEGER NOT NULL DEFAULT 1,
      is_optional INTEGER NOT NULL DEFAULT 0,
      custom_notes TEXT DEFAULT '',
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS care_plan_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      version INTEGER NOT NULL,
      changed_by_user_id INTEGER NOT NULL,
      change_summary TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS game_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      care_plan_id INTEGER,
      game_key TEXT NOT NULL,
      cognitive_domain TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'gentle',
      score INTEGER NOT NULL DEFAULT 0,
      accuracy REAL NOT NULL DEFAULT 0,
      avg_response_ms INTEGER NOT NULL DEFAULT 2500,
      mistakes INTEGER NOT NULL DEFAULT 0,
      hints_used INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 1,
      skipped INTEGER NOT NULL DEFAULT 0,
      duration_sec INTEGER NOT NULL DEFAULT 120,
      fatigue_level TEXT DEFAULT 'comfortable' CHECK(fatigue_level IN ('fresh', 'comfortable', 'tired')),
      details_json TEXT DEFAULT '{}',
      played_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS cognitive_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      domain TEXT NOT NULL CHECK(domain IN ('memory', 'attention', 'recognition', 'problem_solving', 'language', 'processing_speed')),
      current_score REAL NOT NULL DEFAULT 0,
      previous_score REAL NOT NULL DEFAULT 0,
      avg_response_ms INTEGER NOT NULL DEFAULT 0,
      activities_completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(patient_id, domain),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_user_id INTEGER,
      type TEXT NOT NULL CHECK(type IN ('observation', 'attention_area', 'suggestion', 'review_alert', 'difficulty_adjustment')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      supporting_data_json TEXT NOT NULL DEFAULT '{}',
      suggested_action_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected', 'modified')),
      doctor_reason TEXT DEFAULT '',
      is_ai_generated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      uploaded_by_user_id INTEGER NOT NULL,
      person_name TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT '',
      place TEXT DEFAULT '',
      story_text TEXT NOT NULL,
      photo_url TEXT DEFAULT '',
      voice_note_text TEXT DEFAULT '',
      event_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('approved', 'pending', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memory_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      memory_item_id INTEGER,
      activity_type TEXT NOT NULL CHECK(activity_type IN ('photo_recognition', 'name_matching', 'memory_prompt', 'conversation_starter')),
      prompt_text TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      correct_answer TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (memory_item_id) REFERENCES memory_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS virtual_garden (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER UNIQUE NOT NULL,
      water_drops INTEGER NOT NULL DEFAULT 0,
      growth_points INTEGER NOT NULL DEFAULT 0,
      stage TEXT NOT NULL DEFAULT 'Seedling Patch',
      unlocked_flowers_json TEXT NOT NULL DEFAULT '["Marigold"]',
      unlocked_decorations_json TEXT NOT NULL DEFAULT '["Stone Path"]',
      active_days INTEGER NOT NULL DEFAULT 1,
      last_active_date TEXT DEFAULT '',
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS caregiver_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      caregiver_user_id INTEGER NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('mood', 'sleep', 'appetite', 'confusion', 'routine', 'wellbeing')),
      severity TEXT NOT NULL DEFAULT 'mild' CHECK(severity IN ('positive', 'mild', 'notable')),
      observation_text TEXT NOT NULL,
      observed_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_by_doctor INTEGER NOT NULL DEFAULT 0,
      doctor_response TEXT DEFAULT '',
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (caregiver_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS doctor_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_user_id INTEGER NOT NULL,
      note_type TEXT NOT NULL DEFAULT 'review' CHECK(note_type IN ('review', 'assessment', 'care_update', 'caregiver_reply')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (doctor_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS patient_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      is_resolved INTEGER NOT NULL DEFAULT 0,
      resolved_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follow_up_appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_user_id INTEGER NOT NULL,
      scheduled_for TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'completed', 'cancelled', 'requested')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (doctor_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS routine_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('activity', 'appointment', 'meal', 'hydration', 'rest', 'family')),
      time_label TEXT NOT NULL,
      approved_by TEXT DEFAULT 'Doctor Approved',
      completed_today INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      patient_id INTEGER,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consent_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      subject_user_id INTEGER,
      consent_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'granted' CHECK(status IN ('granted', 'withdrawn', 'pending')),
      recorded_by_user_id INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS patient_journey_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      actor_name TEXT DEFAULT 'System',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    seedDatabase();
  }
}

function daysAgoIso(days, hour = 10) {
  const d = new Date(Date.now() - days * 86400000);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function daysAheadIso(days, hour = 11) {
  const d = new Date(Date.now() + days * 86400000);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function dateOnly(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function seedDatabase() {
  const hash = bcrypt.hashSync('Password123!', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash, name, role, status, department, preferred_language, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const drAnanyaId = insertUser.run('dr.ananya@mindful.care', hash, 'Dr. Ananya Rao', 'doctor', 'active', 'Neurology & Cognitive Care', 'English', '+91-98450-11021').lastInsertRowid;
  const drKarthikId = insertUser.run('dr.karthik@mindful.care', hash, 'Dr. Karthik Menon', 'doctor', 'active', 'Geriatric Medicine', 'English', '+91-98450-22045').lastInsertRowid;
  insertUser.run('dr.meera@mindful.care', hash, 'Dr. Meera Iyer', 'doctor', 'pending', 'Behavioral Therapy', 'Tamil', '+91-98450-33099');

  const p1UserId = insertUser.run('patient.lakshmi@mindful.care', hash, 'Lakshmi Narayanan', 'patient', 'active', 'Patient Care', 'Kannada', '+91-98451-44001').lastInsertRowid;
  const p2UserId = insertUser.run('patient.raghavan@mindful.care', hash, 'Raghavan Nair', 'patient', 'active', 'Patient Care', 'Malayalam', '+91-98451-44002').lastInsertRowid;
  const p3UserId = insertUser.run('patient.savitri@mindful.care', hash, 'Savitri Deshmukh', 'patient', 'active', 'Patient Care', 'Hindi', '+91-98451-44003').lastInsertRowid;

  const cgPriyaId = insertUser.run('priya.caregiver@mindful.care', hash, 'Priya Narayanan', 'caregiver', 'active', 'Family Caregiver', 'Kannada', '+91-98452-55001').lastInsertRowid;
  const cgArjunId = insertUser.run('arjun.caregiver@mindful.care', hash, 'Arjun Nair', 'caregiver', 'active', 'Family Caregiver', 'Malayalam', '+91-98452-55002').lastInsertRowid;

  const adminId = insertUser.run('admin@mindful.care', hash, 'Vikram Sethi', 'admin', 'active', 'Hospital Operations', 'English', '+91-98453-66001').lastInsertRowid;

  const insertPatient = db.prepare(`
    INSERT INTO patients (user_id, patient_code, full_name, age, gender, preferred_language, medical_background, initial_assessment, emergency_contact, accessibility_prefs)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1Id = insertPatient.run(
    p1UserId,
    'MM-1042',
    'Lakshmi Narayanan',
    72,
    'Female',
    'Kannada',
    'Mild short-term recall difficulty noted over the past 8 months. Enjoys classical music, gardening, and family photo albums. Mild hypertension managed with morning routine.',
    'Baseline intake recorded: comfortable with gentle 5-10 minute morning activities. Prefers Kannada voice prompts and large readable cards.',
    'Priya Narayanan (Daughter) · +91-98452-55001',
    JSON.stringify({
      language: 'Kannada',
      largeText: true,
      largeButtons: true,
      highContrast: false,
      textToSpeech: true,
      voiceNavigation: false,
      simplifiedScreen: false,
      caregiverAssisted: false
    })
  ).lastInsertRowid;

  const p2Id = insertPatient.run(
    p2UserId,
    'MM-1088',
    'Raghavan Nair',
    76,
    'Male',
    'Malayalam',
    'Retired school principal experiencing occasional word-finding pauses and afternoon fatigue. Strong visual recognition skills.',
    'Baseline intake recorded: responds well to Word Match and Picture Recognition. Needs afternoon rest reminders.',
    'Arjun Nair (Son) · +91-98452-55002',
    JSON.stringify({
      language: 'Malayalam',
      largeText: true,
      largeButtons: false,
      highContrast: false,
      textToSpeech: true,
      voiceNavigation: false,
      simplifiedScreen: false,
      caregiverAssisted: false
    })
  ).lastInsertRowid;

  const p3Id = insertPatient.run(
    p3UserId,
    'MM-1105',
    'Savitri Deshmukh',
    69,
    'Female',
    'Hindi',
    'Early cognitive support program following mild attention drift. Very active in Virtual Garden Therapy.',
    'Baseline intake recorded: high morning motivation, enjoys Pattern Recognition and Recall Challenge.',
    'Rohan Deshmukh (Spouse) · +91-98452-77012',
    JSON.stringify({
      language: 'Hindi',
      largeText: false,
      largeButtons: false,
      highContrast: false,
      textToSpeech: false,
      voiceNavigation: false,
      simplifiedScreen: false,
      caregiverAssisted: false
    })
  ).lastInsertRowid;

  // Doctor access
  const insertDocAccess = db.prepare(`INSERT INTO doctor_patient_access (doctor_user_id, patient_id, is_primary) VALUES (?, ?, ?)`);
  insertDocAccess.run(drAnanyaId, p1Id, 1);
  insertDocAccess.run(drAnanyaId, p2Id, 1);
  insertDocAccess.run(drAnanyaId, p3Id, 1);
  insertDocAccess.run(drKarthikId, p2Id, 0);
  insertDocAccess.run(drKarthikId, p3Id, 1);

  // Caregiver access
  const insertCgAccess = db.prepare(`INSERT INTO caregiver_access (caregiver_user_id, patient_id, relationship, consent_status, granted_by_user_id) VALUES (?, ?, ?, 'approved', ?)`);
  insertCgAccess.run(cgPriyaId, p1Id, 'Daughter', p1UserId);
  insertCgAccess.run(cgArjunId, p2Id, 'Son', p2UserId);

  // Consent records
  const insertConsent = db.prepare(`INSERT INTO consent_records (patient_id, subject_user_id, consent_type, status, recorded_by_user_id) VALUES (?, ?, ?, 'granted', ?)`);
  insertConsent.run(p1Id, cgPriyaId, 'Caregiver Portal & Observation Sharing', p1UserId);
  insertConsent.run(p1Id, drAnanyaId, 'AI Activity Pattern Analysis Support', p1UserId);
  insertConsent.run(p2Id, cgArjunId, 'Caregiver Portal & Observation Sharing', p2UserId);
  insertConsent.run(p3Id, drAnanyaId, 'AI Activity Pattern Analysis Support', p3UserId);

  // Care plans
  const insertPlan = db.prepare(`
    INSERT INTO care_plans (patient_id, doctor_user_id, title, status, duration_days, start_date, end_date, instructions, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const cp1PrevId = insertPlan.run(
    p1Id, drAnanyaId, 'Initial Morning Orientation Plan', 'completed', 14, dateOnly(-21), dateOnly(-7),
    'Complete 2 gentle morning activities with a glass of water. Take a 5-minute break between games.', 1, daysAgoIso(21), daysAgoIso(7)
  ).lastInsertRowid;

  const cp1Id = insertPlan.run(
    p1Id, drAnanyaId, 'Gentle Morning Memory & Focus Plan', 'active', 14, dateOnly(-6), dateOnly(8),
    'Best completed between 9:30 AM and 11:30 AM. Allow short rests between exercises; family assistance is welcome for Memory Lane.', 2, daysAgoIso(6), daysAgoIso(1)
  ).lastInsertRowid;

  const cp2Id = insertPlan.run(
    p2Id, drAnanyaId, 'Language & Visual Recognition Routine', 'active', 30, dateOnly(-10), dateOnly(20),
    'Focus on calm Word Match and Picture Recognition in the morning. Skip if feeling tired in the afternoon.', 1, daysAgoIso(10), daysAgoIso(2)
  ).lastInsertRowid;

  const cp3Id = insertPlan.run(
    p3Id, drKarthikId, 'Balanced 6-Domain Engagement Plan', 'active', 14, dateOnly(-4), dateOnly(10),
    'Enjoy one puzzle and one recall game daily. Celebrate progress in your Virtual Garden!', 1, daysAgoIso(4), daysAgoIso(1)
  ).lastInsertRowid;

  const insertPlanGame = db.prepare(`
    INSERT INTO care_plan_games (care_plan_id, game_key, game_title, cognitive_domain, difficulty, duration_min, repetitions, daily_frequency, is_optional, custom_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Plan 1 games (Lakshmi)
  insertPlanGame.run(cp1Id, 'memory_match', 'Memory Match', 'memory', 'gentle', 10, 1, 1, 0, 'Use spoken cues if needed');
  insertPlanGame.run(cp1Id, 'focus_finder', 'Focus Finder', 'attention', 'gentle', 5, 1, 1, 0, 'Take your time finding each target');
  insertPlanGame.run(cp1Id, 'pattern_recognition', 'Pattern Recognition', 'problem_solving', 'gentle', 5, 1, 1, 0, 'Pause whenever needed');
  insertPlanGame.run(cp1Id, 'picture_recognition', 'Picture Recognition', 'recognition', 'gentle', 5, 1, 1, 1, 'Optional afternoon warm-up');

  // Prev plan 1 games
  insertPlanGame.run(cp1PrevId, 'memory_match', 'Memory Match', 'memory', 'gentle', 8, 1, 1, 0, 'Starter memory warm-up');
  insertPlanGame.run(cp1PrevId, 'word_match', 'Word Match', 'language', 'gentle', 5, 1, 1, 0, 'Simple everyday words');

  // Plan 2 games (Raghavan)
  insertPlanGame.run(cp2Id, 'word_match', 'Word Match', 'language', 'moderate', 8, 1, 1, 0, 'Everyday Malayalam/English familiar words');
  insertPlanGame.run(cp2Id, 'picture_recognition', 'Picture Recognition', 'recognition', 'gentle', 6, 1, 1, 0, 'Household and nature objects');
  insertPlanGame.run(cp2Id, 'focus_finder', 'Focus Finder', 'attention', 'gentle', 5, 1, 1, 0, 'Keep sessions short');

  // Plan 3 games (Savitri)
  insertPlanGame.run(cp3Id, 'recall_challenge', 'Recall Challenge', 'memory', 'moderate', 8, 1, 1, 0, 'Story & sequence recall');
  insertPlanGame.run(cp3Id, 'pattern_recognition', 'Pattern Recognition', 'problem_solving', 'moderate', 6, 1, 1, 0, 'Visual pattern sequencing');
  insertPlanGame.run(cp3Id, 'memory_match', 'Memory Match', 'memory', 'gentle', 6, 1, 1, 0, 'Calm card pairs');

  // Plan history
  const insertPlanHistory = db.prepare(`INSERT INTO care_plan_history (care_plan_id, version, changed_by_user_id, change_summary, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`);
  insertPlanHistory.run(cp1PrevId, 1, drAnanyaId, 'Created initial 14-day orientation care plan', JSON.stringify({ title: 'Initial Morning Orientation Plan', duration_days: 14 }), daysAgoIso(21));
  insertPlanHistory.run(cp1Id, 1, drAnanyaId, 'Created Gentle Morning Memory & Focus Plan', JSON.stringify({ title: 'Gentle Morning Memory & Focus Plan', duration_days: 14 }), daysAgoIso(6));
  insertPlanHistory.run(cp1Id, 2, drAnanyaId, 'Added optional Picture Recognition activity after caregiver feedback', JSON.stringify({ title: 'Gentle Morning Memory & Focus Plan', duration_days: 14 }), daysAgoIso(1));

  // Game sessions — including Lakshmi's consecutive memory decline (82 -> 76 -> 65 -> 58) for Predictive Difficulty Detection!
  const insertSession = db.prepare(`
    INSERT INTO game_sessions (patient_id, care_plan_id, game_key, cognitive_domain, difficulty, score, accuracy, avg_response_ms, mistakes, hints_used, completed, skipped, duration_sec, fatigue_level, details_json, played_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Lakshmi's sessions
  insertSession.run(p1Id, cp1Id, 'memory_match', 'memory', 'gentle', 82, 82, 2400, 1, 0, 1, 0, 210, 'fresh', '{"pairs":6}', daysAgoIso(5, 10));
  insertSession.run(p1Id, cp1Id, 'memory_match', 'memory', 'gentle', 76, 76, 2900, 2, 1, 1, 0, 245, 'comfortable', '{"pairs":6}', daysAgoIso(4, 10));
  insertSession.run(p1Id, cp1Id, 'memory_match', 'memory', 'gentle', 65, 65, 3600, 3, 2, 1, 0, 290, 'tired', '{"pairs":6}', daysAgoIso(2, 18));
  insertSession.run(p1Id, cp1Id, 'memory_match', 'memory', 'gentle', 58, 58, 4300, 4, 2, 1, 0, 330, 'tired', '{"pairs":6}', daysAgoIso(1, 18));

  insertSession.run(p1Id, cp1Id, 'focus_finder', 'attention', 'gentle', 84, 84, 2100, 1, 0, 1, 0, 160, 'fresh', '{"targets":8}', daysAgoIso(5, 10));
  insertSession.run(p1Id, cp1Id, 'focus_finder', 'attention', 'gentle', 62, 62, 3400, 3, 1, 0, 1, 90, 'tired', '{"targets":8,"note":"skipped halfway"}', daysAgoIso(3, 17));
  insertSession.run(p1Id, cp1Id, 'focus_finder', 'attention', 'gentle', 78, 78, 2550, 2, 0, 1, 0, 180, 'comfortable', '{"targets":8}', daysAgoIso(1, 10));

  insertSession.run(p1Id, cp1Id, 'picture_recognition', 'recognition', 'gentle', 90, 90, 1950, 0, 0, 1, 0, 140, 'fresh', '{"items":6}', daysAgoIso(4, 11));
  insertSession.run(p1Id, cp1Id, 'pattern_recognition', 'problem_solving', 'gentle', 80, 80, 2600, 1, 1, 1, 0, 190, 'comfortable', '{"puzzles":5}', daysAgoIso(3, 10));
  insertSession.run(p1Id, cp1PrevId, 'word_match', 'language', 'gentle', 86, 86, 2200, 1, 0, 1, 0, 165, 'fresh', '{"words":6}', daysAgoIso(8, 10));
  insertSession.run(p1Id, cp1Id, 'recall_challenge', 'processing_speed', 'gentle', 74, 74, 3100, 2, 1, 1, 0, 200, 'comfortable', '{"rounds":5}', daysAgoIso(2, 11));

  // Raghavan's sessions
  insertSession.run(p2Id, cp2Id, 'word_match', 'language', 'moderate', 78, 78, 2400, 2, 1, 1, 0, 195, 'fresh', '{}', daysAgoIso(6, 10));
  insertSession.run(p2Id, cp2Id, 'word_match', 'language', 'moderate', 85, 85, 2150, 1, 0, 1, 0, 175, 'fresh', '{}', daysAgoIso(2, 10));
  insertSession.run(p2Id, cp2Id, 'picture_recognition', 'recognition', 'gentle', 92, 92, 1850, 0, 0, 1, 0, 130, 'fresh', '{}', daysAgoIso(3, 10));
  insertSession.run(p2Id, cp2Id, 'focus_finder', 'attention', 'gentle', 0, 0, 0, 0, 0, 0, 1, 15, 'tired', '{"reason":"afternoon fatigue"}', daysAgoIso(2, 16));
  insertSession.run(p2Id, cp2Id, 'focus_finder', 'attention', 'gentle', 0, 0, 0, 0, 0, 0, 1, 10, 'tired', '{"reason":"missed"}', daysAgoIso(1, 16));

  // Savitri's sessions
  insertSession.run(p3Id, cp3Id, 'recall_challenge', 'memory', 'moderate', 88, 88, 2050, 1, 0, 1, 0, 180, 'fresh', '{}', daysAgoIso(3, 9));
  insertSession.run(p3Id, cp3Id, 'pattern_recognition', 'problem_solving', 'moderate', 86, 86, 2300, 1, 0, 1, 0, 195, 'fresh', '{}', daysAgoIso(2, 9));
  insertSession.run(p3Id, cp3Id, 'memory_match', 'memory', 'gentle', 94, 94, 1750, 0, 0, 1, 0, 150, 'fresh', '{}', daysAgoIso(1, 9));

  // Cognitive metrics summary
  const insertMetric = db.prepare(`
    INSERT INTO cognitive_metrics (patient_id, domain, current_score, previous_score, avg_response_ms, activities_completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  // Lakshmi
  insertMetric.run(p1Id, 'memory', 58, 82, 3300, 4, daysAgoIso(1));
  insertMetric.run(p1Id, 'attention', 78, 84, 2680, 3, daysAgoIso(1));
  insertMetric.run(p1Id, 'recognition', 90, 86, 1950, 2, daysAgoIso(4));
  insertMetric.run(p1Id, 'problem_solving', 80, 78, 2600, 2, daysAgoIso(3));
  insertMetric.run(p1Id, 'language', 86, 82, 2200, 2, daysAgoIso(8));
  insertMetric.run(p1Id, 'processing_speed', 74, 79, 3100, 2, daysAgoIso(2));

  // Raghavan
  insertMetric.run(p2Id, 'memory', 81, 79, 2500, 2, daysAgoIso(3));
  insertMetric.run(p2Id, 'attention', 64, 76, 3200, 1, daysAgoIso(1));
  insertMetric.run(p2Id, 'recognition', 92, 88, 1850, 3, daysAgoIso(3));
  insertMetric.run(p2Id, 'problem_solving', 79, 77, 2550, 2, daysAgoIso(4));
  insertMetric.run(p2Id, 'language', 85, 78, 2150, 3, daysAgoIso(2));
  insertMetric.run(p2Id, 'processing_speed', 76, 75, 2700, 2, daysAgoIso(3));

  // Savitri
  insertMetric.run(p3Id, 'memory', 91, 87, 1900, 4, daysAgoIso(1));
  insertMetric.run(p3Id, 'attention', 85, 83, 2100, 3, daysAgoIso(2));
  insertMetric.run(p3Id, 'recognition', 89, 88, 1900, 3, daysAgoIso(2));
  insertMetric.run(p3Id, 'problem_solving', 86, 82, 2300, 3, daysAgoIso(2));
  insertMetric.run(p3Id, 'language', 88, 86, 2000, 2, daysAgoIso(3));
  insertMetric.run(p3Id, 'processing_speed', 84, 82, 2150, 2, daysAgoIso(2));

  // AI Recommendations
  const insertRec = db.prepare(`
    INSERT INTO ai_recommendations (patient_id, doctor_user_id, type, title, message, supporting_data_json, suggested_action_json, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `);
  insertRec.run(
    p1Id, drAnanyaId, 'review_alert',
    'Unusual Consecutive Change in Memory Match Performance',
    'Memory Match accuracy changed across 4 consecutive sessions (82% → 76% → 65% → 58%) while response time rose from 2.4s to 4.3s, especially in late-afternoon/evening sessions. Flagged for doctor review (not a diagnostic indicator).',
    JSON.stringify({ domain: 'memory', sessions: [82, 76, 65, 58], baseline_ms: 2400, latest_ms: 4300, time_of_day_note: 'Drops occurred at 18:00 with fatigue=tired' }),
    JSON.stringify({ action: 'adjust_schedule_and_difficulty', game_key: 'memory_match', difficulty: 'gentle', duration_min: 6, note: 'Move Memory Match to morning hours & reduce session length to 6 mins' }),
    daysAgoIso(1)
  );
  insertRec.run(
    p1Id, drAnanyaId, 'suggestion',
    'Shift Attention & Memory Activities to Morning Window',
    'Morning sessions (10:00 AM) average 82% accuracy with "fresh" feedback, whereas evening sessions average 61.5% with "tired" feedback. Consider shorter 5-minute exercises earlier in the day.',
    JSON.stringify({ morning_avg: 82, evening_avg: 61.5, caregiver_reports: 2 }),
    JSON.stringify({ action: 'update_instructions', instruction_addition: 'Prioritize activities before 11:30 AM.' }),
    daysAgoIso(1)
  );
  insertRec.run(
    p2Id, drAnanyaId, 'attention_area',
    'Two Consecutive Skipped Focus Finder Sessions',
    'Raghavan skipped two scheduled afternoon Focus Finder activities citing tiredness. Word Match accuracy improved from 78% to 85% in morning sessions.',
    JSON.stringify({ skipped_count: 2, game: 'focus_finder', language_improvement: '+7%' }),
    JSON.stringify({ action: 'shorten_activity', game_key: 'focus_finder', duration_min: 3 }),
    daysAgoIso(1)
  );

  // Memory Lane items
  const insertMemory = db.prepare(`
    INSERT INTO memory_items (patient_id, uploaded_by_user_id, person_name, relationship, place, story_text, photo_url, voice_note_text, event_date, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const m1Id = insertMemory.run(
    p1Id, cgPriyaId, 'Priya Narayanan', 'Daughter', 'Lalbagh Botanical Garden, Bengaluru',
    'Every Sunday morning in 2018 we walked past the glass house and drank warm filter coffee near the lotus pond.',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=600&q=80',
    'Amma, remember our Sunday walks at Lalbagh and the jasmine flowers you picked?',
    '2018-08-12', 'approved', daysAgoIso(10)
  ).lastInsertRowid;

  const m2Id = insertMemory.run(
    p1Id, cgPriyaId, 'Aarav Narayanan', 'Grandson', 'Mysuru Palace Courtyard',
    'Aarav learned to ride his blue bicycle right outside the courtyard while you clapped and sang his favorite rhyme.',
    'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?auto=format&fit=crop&w=600&q=80',
    'Ajji! Look at my blue bicycle in Mysuru — you always kept mango slices ready for me.',
    '2021-05-04', 'approved', daysAgoIso(8)
  ).lastInsertRowid;

  insertMemory.run(
    p1Id, cgPriyaId, 'Suresh Narayanan', 'Husband', 'Malleswaram Home Veranda',
    'Evening Carnatic radio sessions on the veranda with fresh jasmine and two cups of ginger tea.',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
    'Listening to MS Subbulakshmi on the veranda every Friday evening.',
    '2015-11-20', 'approved', daysAgoIso(6)
  );

  insertMemory.run(
    p1Id, cgPriyaId, 'Kavya Rao', 'Sister', 'Udupi Temple Street',
    'Childhood Diwali festival lighting clay diyas along the steps together.',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
    'Submitted by Priya for review — childhood Diwali memory.',
    '1974-10-18', 'pending', daysAgoIso(1)
  );

  insertMemory.run(
    p2Id, cgArjunId, 'Arjun Nair', 'Son', 'Kochi Marine Drive',
    'Weekend boat rides along the backwaters after school exams.',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
    'Achan, we always stopped for banana chips by the jetty.',
    '2019-04-15', 'approved', daysAgoIso(7)
  );

  // Memory activities
  const insertMemAct = db.prepare(`INSERT INTO memory_activities (patient_id, memory_item_id, activity_type, prompt_text, options_json, correct_answer) VALUES (?, ?, ?, ?, ?, ?)`);
  insertMemAct.run(p1Id, m1Id, 'photo_recognition', 'Who walked with you past the Lalbagh glass house on Sunday mornings?', JSON.stringify(['Priya Narayanan (Daughter)', 'Meera Iyer', 'Raghavan Nair']), 'Priya Narayanan (Daughter)');
  insertMemAct.run(p1Id, m2Id, 'name_matching', 'Who learned to ride a blue bicycle in Mysuru while you cheered?', JSON.stringify(['Aarav Narayanan (Grandson)', 'Vikram Sethi', 'Karthik Menon']), 'Aarav Narayanan (Grandson)');

  // Virtual Garden
  const insertGarden = db.prepare(`
    INSERT INTO virtual_garden (patient_id, water_drops, growth_points, stage, unlocked_flowers_json, unlocked_decorations_json, active_days, last_active_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertGarden.run(p1Id, 6, 42, 'Blooming Courtyard', JSON.stringify(['Marigold', 'Jasmine', 'Lotus']), JSON.stringify(['Stone Path', 'Birdbath']), 9, dateOnly(-1));
  insertGarden.run(p2Id, 4, 28, 'Sprouting Terrace', JSON.stringify(['Marigold', 'Hibiscus']), JSON.stringify(['Stone Path']), 6, dateOnly(-2));
  insertGarden.run(p3Id, 9, 64, 'Sunlit Sanctuary', JSON.stringify(['Marigold', 'Jasmine', 'Lotus', 'Rose']), JSON.stringify(['Stone Path', 'Birdbath', 'Wooden Bench']), 12, dateOnly(0));

  // Caregiver observations
  const insertObs = db.prepare(`
    INSERT INTO caregiver_observations (patient_id, caregiver_user_id, category, severity, observation_text, observed_at, reviewed_by_doctor, doctor_response)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertObs.run(p1Id, cgPriyaId, 'routine', 'notable', 'Amma seemed noticeably tired during evening activities around 6 PM and asked to stop halfway.', daysAgoIso(2, 19), 0, '');
  insertObs.run(p1Id, cgPriyaId, 'sleep', 'mild', 'Woke up twice during the night; felt calmer after listening to morning music.', daysAgoIso(3, 9), 1, 'Thank you Priya — let us keep activities in the morning window.');
  insertObs.run(p1Id, cgPriyaId, 'mood', 'positive', 'Smiled warmly while looking at Aarav’s Mysuru bicycle photo in Memory Lane.', daysAgoIso(1, 11), 0, '');
  insertObs.run(p2Id, cgArjunId, 'wellbeing', 'notable', 'Father felt drowsy after lunch and skipped his afternoon Focus Finder game.', daysAgoIso(1, 17), 0, '');

  // Doctor notes
  const insertNote = db.prepare(`INSERT INTO doctor_notes (patient_id, doctor_user_id, note_type, content, created_at) VALUES (?, ?, ?, ?, ?)`);
  insertNote.run(p1Id, drAnanyaId, 'assessment', 'Patient engages very well with familiar Kannada prompts and Memory Lane items. Monitor afternoon fatigue.', daysAgoIso(6));
  insertNote.run(p2Id, drAnanyaId, 'review', 'Strong language and object recognition performance. Consider shifting attention task to pre-lunch.', daysAgoIso(2));

  // Patient alerts
  const insertAlert = db.prepare(`INSERT INTO patient_alerts (patient_id, alert_type, severity, title, description, is_resolved, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`);
  insertAlert.run(p1Id, 'performance_shift', 'high', 'Memory Match consecutive change (82% → 58%)', 'Four consecutive sessions showed declining accuracy and slower response times in evening hours.', daysAgoIso(1));
  insertAlert.run(p2Id, 'missed_activities', 'medium', '2 skipped Focus Finder sessions', 'Scheduled afternoon attention tasks were skipped twice this week.', daysAgoIso(1));

  // Follow-up appointments
  const insertFollowup = db.prepare(`INSERT INTO follow_up_appointments (patient_id, doctor_user_id, scheduled_for, reason, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  insertFollowup.run(p1Id, drAnanyaId, daysAheadIso(2, 10), 'Bi-weekly Care Plan & Evening Fatigue Review', 'scheduled', 'Review morning vs evening activity timing with Priya.', daysAgoIso(3));
  insertFollowup.run(p2Id, drAnanyaId, daysAheadIso(4, 15), 'Monthly Language & Attention Check-in', 'scheduled', 'Discuss Focus Finder duration adjustment.', daysAgoIso(4));
  insertFollowup.run(p3Id, drKarthikId, daysAheadIso(6, 11), '14-Day Care Plan Renewal', 'scheduled', 'Review Recall Challenge progress.', daysAgoIso(2));
  insertFollowup.run(p1Id, drAnanyaId, daysAgoIso(7, 10), 'Initial 14-Day Plan Review', 'completed', 'Transitioned smoothly to Version 2 plan.', daysAgoIso(7));

  // Routine reminders for patients
  const insertReminder = db.prepare(`INSERT INTO routine_reminders (patient_id, title, category, time_label, approved_by, completed_today) VALUES (?, ?, ?, ?, ?, ?)`);
  insertReminder.run(p1Id, 'Morning Warm Water & Breakfast', 'meal', '08:30 AM', 'Doctor & Family Approved', 1);
  insertReminder.run(p1Id, 'Morning Mindful Games (Memory & Focus)', 'activity', '10:00 AM', 'Dr. Ananya Rao', 0);
  insertReminder.run(p1Id, 'Afternoon Hydration & Quiet Rest', 'rest', '02:30 PM', 'Dr. Ananya Rao', 0);
  insertReminder.run(p1Id, 'Browse Family Memory Lane with Priya', 'family', '05:00 PM', 'Priya Narayanan', 0);

  insertReminder.run(p2Id, 'Morning Word Match Session', 'activity', '09:30 AM', 'Dr. Ananya Rao', 0);
  insertReminder.run(p2Id, 'Midday Hydration Reminder', 'hydration', '12:30 PM', 'Doctor Approved', 0);

  insertReminder.run(p3Id, 'Morning Puzzle & Garden Check', 'activity', '09:00 AM', 'Dr. Karthik Menon', 1);

  // Notifications
  const insertNotif = db.prepare(`INSERT INTO notifications (user_id, patient_id, title, message, type, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`);
  insertNotif.run(drAnanyaId, p1Id, 'AI Review Alert: Lakshmi Narayanan', 'Memory Match performance pattern flagged for your review.', 'alert', daysAgoIso(1));
  insertNotif.run(cgPriyaId, p1Id, 'Upcoming Doctor Follow-up', 'Video review with Dr. Ananya Rao scheduled in 2 days at 10:00 AM.', 'appointment', daysAgoIso(1));
  insertNotif.run(cgArjunId, p2Id, 'Missed Afternoon Activity', 'Raghavan skipped Focus Finder today — gentle reminder enabled.', 'reminder', daysAgoIso(1));

  // Patient Journey Events
  const insertJourney = db.prepare(`INSERT INTO patient_journey_events (patient_id, event_type, title, description, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`);
  insertJourney.run(p1Id, 'profile_created', 'Patient Profile Registered', 'Lakshmi Narayanan registered with Kannada & English accessibility preferences.', 'Vikram Sethi (Admin)', daysAgoIso(22));
  insertJourney.run(p1Id, 'assessment', 'Initial Assessment Recorded', 'Baseline intake completed; gentle morning cognitive routine recommended.', 'Dr. Ananya Rao', daysAgoIso(21));
  insertJourney.run(p1Id, 'care_plan', 'First Care Plan Assigned', 'Initial Morning Orientation Plan (14 days) published to patient portal.', 'Dr. Ananya Rao', daysAgoIso(21));
  insertJourney.run(p1Id, 'memory_added', 'Family Memories Added', 'Priya contributed 3 family stories and photographs from Lalbagh & Mysuru.', 'Priya Narayanan (Caregiver)', daysAgoIso(10));
  insertJourney.run(p1Id, 'care_plan', 'Care Plan Updated (v2)', 'Gentle Morning Memory & Focus Plan activated.', 'Dr. Ananya Rao', daysAgoIso(6));
  insertJourney.run(p1Id, 'ai_observation', 'AI Observation Generated', 'Mindful Intelligence flagged consecutive accuracy shift in Memory Match (82% → 58%).', 'Mindful Intelligence', daysAgoIso(1));
  insertJourney.run(p1Id, 'follow_up', 'Follow-up Scheduled', 'Bi-weekly Care Plan & Evening Fatigue Review scheduled.', 'Dr. Ananya Rao', daysAgoIso(3));

  // Audit logs
  const insertAudit = db.prepare(`INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  insertAudit.run(adminId, 'admin', 'PATIENT_ASSIGNED', 'patient', String(p1Id), 'Assigned patient MM-1042 to Dr. Ananya Rao', daysAgoIso(22));
  insertAudit.run(drAnanyaId, 'doctor', 'CARE_PLAN_PUBLISHED', 'care_plan', String(cp1Id), 'Published Gentle Morning Memory & Focus Plan v2', daysAgoIso(6));
  insertAudit.run(cgPriyaId, 'caregiver', 'MEMORY_CONTRIBUTION', 'memory_item', String(m1Id), 'Uploaded Lalbagh memory story with patient consent', daysAgoIso(10));
  insertAudit.run(drAnanyaId, 'doctor', 'PATIENT_RECORD_VIEWED', 'patient', String(p1Id), 'Reviewed cognitive domain metrics and AI alerts', daysAgoIso(1));
}
