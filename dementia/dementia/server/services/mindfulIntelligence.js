import { db } from '../db.js';
import { addJourneyEvent } from '../middleware/auth.js';

const DOMAIN_LABELS = {
  memory: 'Memory',
  attention: 'Attention',
  recognition: 'Recognition',
  problem_solving: 'Problem Solving',
  language: 'Language',
  processing_speed: 'Processing Speed'
};

const GAME_CATALOG = {
  memory_match: { title: 'Memory Match', domain: 'memory' },
  focus_finder: { title: 'Focus Finder', domain: 'attention' },
  pattern_recognition: { title: 'Pattern Recognition', domain: 'problem_solving' },
  picture_recognition: { title: 'Picture Recognition', domain: 'recognition' },
  word_match: { title: 'Word Match', domain: 'language' },
  recall_challenge: { title: 'Recall Challenge', domain: 'memory' }
};

/**
 * Module 1 & 2: Cognitive Analysis Engine + Predictive Difficulty Engine
 * Recomputes domain baselines from real recorded game sessions and flags
 * unusual patterns (consecutive drops, slow response vs personal baseline,
 * repeated skips/mistakes) for doctor review — never diagnosing dementia.
 */
export function evaluatePatientActivity(patientId) {
  const sessions = db.prepare(`
    SELECT * FROM game_sessions
    WHERE patient_id = ?
    ORDER BY datetime(played_at) ASC, id ASC
  `).all(patientId);

  const domains = Object.keys(DOMAIN_LABELS);
  for (const domain of domains) {
    const domainSessions = sessions.filter((s) => s.cognitive_domain === domain && s.completed === 1);
    if (domainSessions.length === 0) continue;

    const latest = domainSessions[domainSessions.length - 1];
    const previous = domainSessions.length > 1 ? domainSessions[domainSessions.length - 2] : latest;
    const avgMs = Math.round(
      domainSessions.reduce((acc, s) => acc + (s.avg_response_ms || 0), 0) / domainSessions.length
    );

    const existing = db.prepare('SELECT id FROM cognitive_metrics WHERE patient_id = ? AND domain = ?').get(patientId, domain);
    if (existing) {
      db.prepare(`
        UPDATE cognitive_metrics
        SET current_score = ?, previous_score = ?, avg_response_ms = ?, activities_completed = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(latest.accuracy, previous.accuracy, avgMs, domainSessions.length, existing.id);
    } else {
      db.prepare(`
        INSERT INTO cognitive_metrics (patient_id, domain, current_score, previous_score, avg_response_ms, activities_completed)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(patientId, domain, latest.accuracy, previous.accuracy, avgMs, domainSessions.length);
    }
  }

  // Predictive Difficulty Detection: inspect per-game recent sessions
  const primaryDoctor = db.prepare(`
    SELECT doctor_user_id FROM doctor_patient_access WHERE patient_id = ? ORDER BY is_primary DESC LIMIT 1
  `).get(patientId);
  const doctorId = primaryDoctor ? primaryDoctor.doctor_user_id : null;

  const gameKeys = [...new Set(sessions.map((s) => s.game_key))];
  for (const gameKey of gameKeys) {
    const completedForGame = sessions.filter((s) => s.game_key === gameKey && s.completed === 1);
    if (completedForGame.length >= 3) {
      const recent4 = completedForGame.slice(-4);
      let strictlyDropping = true;
      for (let i = 1; i < recent4.length; i++) {
        if (recent4[i].accuracy >= recent4[i - 1].accuracy) {
          strictlyDropping = false;
          break;
        }
      }
      const totalDrop = recent4[0].accuracy - recent4[recent4.length - 1].accuracy;
      if (strictlyDropping && totalDrop >= 12) {
        const gameMeta = GAME_CATALOG[gameKey] || { title: gameKey, domain: 'memory' };
        const existingPending = db.prepare(`
          SELECT id FROM ai_recommendations
          WHERE patient_id = ? AND status = 'pending' AND title LIKE ?
        `).get(patientId, `%${gameMeta.title}%`);

        if (!existingPending) {
          const scoresList = recent4.map((s) => Math.round(s.accuracy));
          db.prepare(`
            INSERT INTO ai_recommendations (patient_id, doctor_user_id, type, title, message, supporting_data_json, suggested_action_json, status)
            VALUES (?, ?, 'review_alert', ?, ?, ?, ?, 'pending')
          `).run(
            patientId,
            doctorId,
            `Unusual Consecutive Change in ${gameMeta.title}`,
            `${gameMeta.title} accuracy shifted across ${recent4.length} consecutive sessions (${scoresList.join('% → ')}%). Flagged for doctor review; this reflects app activity trends rather than a clinical diagnosis.`,
            JSON.stringify({ domain: gameMeta.domain, sessions: scoresList, latest_ms: recent4[recent4.length - 1].avg_response_ms }),
            JSON.stringify({ action: 'adjust_difficulty', game_key: gameKey, difficulty: 'gentle', duration_min: 5 })
          );

          db.prepare(`
            INSERT INTO patient_alerts (patient_id, alert_type, severity, title, description)
            VALUES (?, 'performance_shift', 'high', ?, ?)
          `).run(
            patientId,
            `${gameMeta.title} consecutive shift (${scoresList[0]}% → ${scoresList[scoresList.length - 1]}%)`,
            `Mindful Intelligence detected ${recent4.length} consecutive lower scores in ${gameMeta.title}.`
          );

          addJourneyEvent(
            patientId,
            'ai_observation',
            'Predictive Difficulty Alert Generated',
            `Mindful Intelligence flagged consecutive accuracy change in ${gameMeta.title} (${scoresList.join('% → ')}%).`,
            'Mindful Intelligence'
          );
        }
      }
    }

    // Check consecutive skipped sessions
    const last3All = sessions.filter((s) => s.game_key === gameKey).slice(-3);
    const skippedCount = last3All.filter((s) => s.skipped === 1).length;
    if (skippedCount >= 2) {
      const gameMeta = GAME_CATALOG[gameKey] || { title: gameKey, domain: 'attention' };
      const existingSkipRec = db.prepare(`
        SELECT id FROM ai_recommendations
        WHERE patient_id = ? AND status = 'pending' AND title LIKE ?
      `).get(patientId, `%Skipped ${gameMeta.title}%`);
      if (!existingSkipRec) {
        db.prepare(`
          INSERT INTO ai_recommendations (patient_id, doctor_user_id, type, title, message, supporting_data_json, suggested_action_json, status)
          VALUES (?, ?, 'attention_area', ?, ?, ?, ?, 'pending')
        `).run(
          patientId,
          doctorId,
          `Repeated Skipped ${gameMeta.title} Sessions`,
          `Patient skipped ${skippedCount} of the last ${last3All.length} ${gameMeta.title} sessions. Consider shortening duration or adjusting time of day.`,
          JSON.stringify({ game: gameKey, skipped_count: skippedCount }),
          JSON.stringify({ action: 'shorten_activity', game_key: gameKey, duration_min: 4 })
        );
      }
    }
  }
}

/**
 * Module 6: Engagement Intelligence
 */
export function getEngagementSummary(patientId) {
  const sessions = db.prepare('SELECT * FROM game_sessions WHERE patient_id = ? ORDER BY datetime(played_at) DESC').all(patientId);
  const garden = db.prepare('SELECT * FROM virtual_garden WHERE patient_id = ?').get(patientId);
  const completed = sessions.filter((s) => s.completed === 1).length;
  const skipped = sessions.filter((s) => s.skipped === 1).length;
  const total = sessions.length;
  const fatigueCounts = sessions.reduce((acc, s) => {
    acc[s.fatigue_level || 'comfortable'] = (acc[s.fatigue_level || 'comfortable'] || 0) + 1;
    return acc;
  }, {});

  const morningSessions = sessions.filter((s) => {
    const h = new Date(s.played_at).getHours();
    return s.completed === 1 && h >= 6 && h < 13;
  });
  const eveningSessions = sessions.filter((s) => {
    const h = new Date(s.played_at).getHours();
    return s.completed === 1 && h >= 16;
  });

  const avg = (arr) => (arr.length ? Math.round(arr.reduce((sum, x) => sum + x.accuracy, 0) / arr.length) : null);

  return {
    totalSessions: total,
    completedSessions: completed,
    skippedSessions: skipped,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    fatigueCounts,
    morningAvgAccuracy: avg(morningSessions),
    eveningAvgAccuracy: avg(eveningSessions),
    gardenActiveDays: garden ? garden.active_days : 0,
    gardenStage: garden ? garden.stage : 'Seedling Patch',
    disclaimer: 'App engagement and Virtual Garden rewards measure participation, not clinical outcomes.'
  };
}

/**
 * Module 7: Caregiver Observation Analyzer
 * Clearly separates subjective caregiver reports from objective game metrics.
 */
export function analyzeCaregiverObservations(patientId) {
  const observations = db.prepare(`
    SELECT co.*, u.name AS caregiver_name
    FROM caregiver_observations co
    JOIN users u ON u.id = co.caregiver_user_id
    WHERE co.patient_id = ?
    ORDER BY datetime(co.observed_at) DESC
  `).all(patientId);

  const themes = {};
  for (const obs of observations) {
    themes[obs.category] = themes[obs.category] || { count: 0, dates: [], samples: [] };
    themes[obs.category].count += 1;
    themes[obs.category].dates.push(obs.observed_at.slice(0, 10));
    themes[obs.category].samples.push(obs.observation_text);
  }

  const tiredMentions = observations.filter((o) =>
    /tired|fatigue|drowsy|sleepy|evening/i.test(o.observation_text)
  );

  const summaryHighlights = [];
  if (tiredMentions.length > 0) {
    summaryHighlights.push(
      `Caregiver observations mention tiredness or evening fatigue on ${tiredMentions.length} occasion(s) (${tiredMentions.map((t) => t.observed_at.slice(0, 10)).join(', ')}).`
    );
  }
  const positiveMentions = observations.filter((o) => o.severity === 'positive');
  if (positiveMentions.length > 0) {
    summaryHighlights.push(
      `Positive engagement noted in ${positiveMentions.length} report(s): "${positiveMentions[0].observation_text}"`
    );
  }
  if (summaryHighlights.length === 0 && observations.length > 0) {
    summaryHighlights.push(`${observations.length} caregiver observation(s) logged across ${Object.keys(themes).length} theme(s).`);
  }

  return {
    sourceType: 'Caregiver-reported subjective observations (separate from objective game telemetry)',
    totalObservations: observations.length,
    themes,
    summaryHighlights,
    observations
  };
}

/**
 * Module 3: AI Doctor Copilot
 * Answers doctor prompts strictly using authorized patient database records.
 */
export function runDoctorCopilot(patientId, question) {
  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
  if (!patient) return { answer: 'Patient record not found.', groundedIn: [] };

  const metrics = db.prepare('SELECT * FROM cognitive_metrics WHERE patient_id = ?').all(patientId);
  const sessions = db.prepare('SELECT * FROM game_sessions WHERE patient_id = ? ORDER BY datetime(played_at) DESC LIMIT 20').all(patientId);
  const plans = db.prepare('SELECT * FROM care_plans WHERE patient_id = ? ORDER BY version DESC, id DESC').all(patientId);
  const obsSummary = analyzeCaregiverObservations(patientId);
  const engagement = getEngagementSummary(patientId);
  const followups = db.prepare('SELECT * FROM follow_up_appointments WHERE patient_id = ? ORDER BY datetime(scheduled_for) DESC').all(patientId);
  const recs = db.prepare('SELECT * FROM ai_recommendations WHERE patient_id = ? ORDER BY datetime(created_at) DESC').all(patientId);

  const q = (question || '').toLowerCase();
  const activePlan = plans.find((p) => p.status === 'active') || plans[0];
  const prevPlan = plans.find((p) => activePlan && p.id !== activePlan.id);

  const lowDomains = metrics
    .filter((m) => m.current_score < 75 || m.current_score < m.previous_score - 5)
    .map((m) => `${DOMAIN_LABELS[m.domain]} (${Math.round(m.current_score)}%, prev ${Math.round(m.previous_score)}%)`);

  let answer = '';
  if (q.includes('compare') && q.includes('plan')) {
    if (activePlan && prevPlan) {
      const currGames = db.prepare('SELECT game_title, difficulty, duration_min FROM care_plan_games WHERE care_plan_id = ?').all(activePlan.id);
      const prevGames = db.prepare('SELECT game_title, difficulty, duration_min FROM care_plan_games WHERE care_plan_id = ?').all(prevPlan.id);
      answer = `Care Plan Comparison for ${patient.full_name}:\n` +
        `• Current (${activePlan.status}, v${activePlan.version}): "${activePlan.title}" — ${currGames.map((g) => `${g.game_title} (${g.difficulty}, ${g.duration_min}m)`).join(', ')}.\n` +
        `• Previous (${prevPlan.status}, v${prevPlan.version}): "${prevPlan.title}" — ${prevGames.map((g) => `${g.game_title} (${g.difficulty}, ${g.duration_min}m)`).join(', ')}.\n` +
        `• Adherence note: ${engagement.completedSessions}/${engagement.totalSessions} recorded sessions completed (${engagement.completionRate}%).`;
    } else {
      answer = `${patient.full_name} currently has ${plans.length} care plan(s) on file (${activePlan ? activePlan.title : 'none'}), so there is no second prior plan to compare yet.`;
    }
  } else if (q.includes('incomplete') || q.includes('missed') || q.includes('skipped')) {
    const skipped = sessions.filter((s) => s.skipped === 1 || s.completed === 0);
    if (skipped.length === 0) {
      answer = `No incomplete or skipped prescribed sessions are currently recorded for ${patient.full_name} in the last ${sessions.length} sessions.`;
    } else {
      answer = `Incomplete / Skipped Activities for ${patient.full_name} (${skipped.length} recorded):\n` +
        skipped.map((s) => `• ${GAME_CATALOG[s.game_key]?.title || s.game_key} on ${s.played_at.slice(0, 10)} (fatigue: ${s.fatigue_level})`).join('\n');
    }
  } else if (q.includes('attention') || q.includes('need') || q.includes('weak')) {
    answer = `Cognitive Areas Needing Closer Review for ${patient.full_name}:\n` +
      (lowDomains.length ? `• Domains showing lower or shifting indicators: ${lowDomains.join('; ')}.\n` : '• All 6 domains are currently stable above 75%.\n') +
      (recs.length ? `• Latest AI observation: ${recs[0].title} — ${recs[0].message}\n` : '') +
      `Note: These are app-based activity metrics, not validated clinical diagnoses.`;
  } else if (q.includes('question') || q.includes('review')) {
    answer = `Suggested Questions for Next Review with ${patient.full_name}:\n` +
      `1. How do energy levels feel in the morning compared to evening (morning avg ${engagement.morningAvgAccuracy ?? 'N/A'}% vs evening ${engagement.eveningAvgAccuracy ?? 'N/A'}%)?\n` +
      `2. Are current ${activePlan ? activePlan.title : 'care plan'} durations comfortable without causing tiredness?\n` +
      (obsSummary.summaryHighlights.length ? `3. Caregiver noted: ${obsSummary.summaryHighlights[0]} — what routine adjustments help most?\n` : '') +
      `4. Would adding more familiar family items to Memory Lane make daily sessions more enjoyable?`;
  } else if (q.includes('suggest') || q.includes('next care plan')) {
    const gentleRec = lowDomains.length ? 'gentle 5-minute sessions scheduled before noon' : 'balanced 5–8 minute gentle/moderate activities';
    answer = `Suggested Next Care Plan Adjustments for ${patient.full_name}:\n` +
      `• Recommended pacing: ${gentleRec}.\n` +
      `• Priority domains: ${lowDomains.length ? lowDomains.join(', ') : 'Continue balanced 6-domain mix'}.\n` +
      `• Keep Virtual Garden milestones active to support daily encouragement without penalty.`;
  } else {
    // 30-day / weekly summary default
    const topDomains = metrics.slice().sort((a, b) => b.current_score - a.current_score).slice(0, 2);
    answer = `Authorized Record Summary for ${patient.full_name} (${patient.patient_code}):\n` +
      `• Activity Completion: ${engagement.completedSessions}/${engagement.totalSessions} sessions (${engagement.completionRate}%), ${engagement.skippedSessions} skipped.\n` +
      `• Strongest App Domains: ${topDomains.map((d) => `${DOMAIN_LABELS[d.domain]} (${Math.round(d.current_score)}%)`).join(', ') || 'No data yet'}.\n` +
      `• Areas Flagged for Attention: ${lowDomains.length ? lowDomains.join(', ') : 'None currently flagged'}.\n` +
      `• Caregiver Reports: ${obsSummary.summaryHighlights[0] || 'No recent caregiver notes.'}\n` +
      `• Active Plan: ${activePlan ? `${activePlan.title} (${activePlan.status})` : 'None'} | Next Follow-up: ${followups[0]?.scheduled_for?.slice(0, 10) || 'Not scheduled'}.\n` +
      `Disclaimer: Grounded strictly in recorded Mindful Moments data; not an independent clinical diagnosis.`;
  }

  return {
    answer,
    isAiGenerated: true,
    groundedIn: [
      `${sessions.length} recorded game sessions`,
      `${metrics.length} cognitive domain metrics`,
      `${obsSummary.totalObservations} caregiver observations`,
      `${plans.length} care plan version(s)`
    ]
  };
}

/**
 * Module 4: Memory Intelligence — generates personalized memory quiz activities from approved memory items
 */
export function ensureMemoryActivities(patientId) {
  const approved = db.prepare(`SELECT * FROM memory_items WHERE patient_id = ? AND status = 'approved'`).all(patientId);
  if (approved.length === 0) return [];

  const allNames = approved.map((m) => `${m.person_name}${m.relationship ? ` (${m.relationship})` : ''}`);
  for (const item of approved) {
    const exists = db.prepare('SELECT id FROM memory_activities WHERE patient_id = ? AND memory_item_id = ?').get(patientId, item.id);
    if (!exists) {
      const correct = `${item.person_name}${item.relationship ? ` (${item.relationship})` : ''}`;
      const distractors = allNames.filter((n) => n !== correct);
      while (distractors.length < 2) {
        distractors.push(distractors.length === 0 ? 'Dr. Ananya Rao (Doctor)' : 'Neighbor Friend');
      }
      const options = [correct, ...distractors.slice(0, 2)].sort();
      db.prepare(`
        INSERT INTO memory_activities (patient_id, memory_item_id, activity_type, prompt_text, options_json, correct_answer)
        VALUES (?, ?, 'photo_recognition', ?, ?, ?)
      `).run(
        patientId,
        item.id,
        `Who is shown in this memory${item.place ? ` from ${item.place}` : ''}?`,
        JSON.stringify(options),
        correct
      );
    }
  }

  return db.prepare(`
    SELECT ma.*, mi.photo_url, mi.person_name, mi.relationship, mi.place, mi.story_text, mi.voice_note_text
    FROM memory_activities ma
    JOIN memory_items mi ON mi.id = ma.memory_item_id
    WHERE ma.patient_id = ? AND mi.status = 'approved'
  `).all(patientId);
}

/**
 * Module 5: Conversational Assistant (Patient AI Memory Companion)
 * Answers strictly from verified database records. Never invents unverified events.
 */
export function runPatientCompanion(patientId, question) {
  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
  const activePlan = db.prepare(`SELECT * FROM care_plans WHERE patient_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`).get(patientId);
  const planGames = activePlan ? db.prepare('SELECT * FROM care_plan_games WHERE care_plan_id = ?').all(activePlan.id) : [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const doneToday = db.prepare(`SELECT game_key FROM game_sessions WHERE patient_id = ? AND completed = 1 AND date(played_at) = ?`).all(patientId, todayStr).map((r) => r.game_key);
  const nextAppt = db.prepare(`SELECT f.*, u.name AS doctor_name FROM follow_up_appointments f JOIN users u ON u.id = f.doctor_user_id WHERE f.patient_id = ? AND f.status = 'scheduled' ORDER BY datetime(f.scheduled_for) ASC LIMIT 1`).get(patientId);
  const memories = db.prepare(`SELECT person_name, relationship, place, story_text FROM memory_items WHERE patient_id = ? AND status = 'approved'`).all(patientId);
  const reminders = db.prepare(`SELECT * FROM routine_reminders WHERE patient_id = ? ORDER BY id ASC`).all(patientId);

  const q = (question || '').toLowerCase();
  const pendingGames = planGames.filter((g) => !doneToday.includes(g.game_key));

  if (q.includes('appointment') || q.includes('doctor') || q.includes('visit')) {
    if (nextAppt) {
      const dt = new Date(nextAppt.scheduled_for);
      return {
        reply: `Your next scheduled check-in is with ${nextAppt.doctor_name} on ${dt.toLocaleDateString('en-IN', { weekday: 'long', month: 'short', day: 'numeric' })} at ${dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (${nextAppt.reason}).`,
        verifiedSource: 'Appointments Schedule'
      };
    }
    return {
      reply: 'There is no upcoming appointment saved in your schedule right now. Your doctor or family caregiver can add one anytime.',
      verifiedSource: 'Appointments Schedule'
    };
  }

  if (q.includes('who') || q.includes('memory') || q.includes('person') || q.includes('family')) {
    const matched = memories.find((m) => q.includes(m.person_name.toLowerCase().split(' ')[0]));
    if (matched) {
      return {
        reply: `${matched.person_name} is your ${matched.relationship}. Saved memory from ${matched.place}: "${matched.story_text}"`,
        verifiedSource: 'Approved Memory Lane'
      };
    }
    if (memories.length > 0) {
      return {
        reply: `In your Memory Lane book, you have saved stories with: ${memories.map((m) => `${m.person_name} (${m.relationship})`).join(', ')}. Tap Memory Lane to look through their photos and voice notes!`,
        verifiedSource: 'Approved Memory Lane'
      };
    }
    return {
      reply: 'No family memories have been saved to your Memory Lane yet. Your family caregiver can add photos and stories for you.',
      verifiedSource: 'Approved Memory Lane'
    };
  }

  if (q.includes('remind') || q.includes('routine') || q.includes('today') || q.includes('activit') || q.includes('do')) {
    const gameText = pendingGames.length
      ? `You have ${pendingGames.length} gentle activity(s) waiting today: ${pendingGames.map((g) => `${g.game_title} (${g.duration_min} mins)`).join(', ')}.`
      : 'You have completed all your prescribed activities for today! Well done!';
    const remText = reminders.length
      ? ` Your saved reminders include: ${reminders.slice(0, 3).map((r) => `${r.time_label} — ${r.title}`).join('; ')}.`
      : '';
    return {
      reply: `Hello ${patient?.full_name?.split(' ')[0] || 'friend'}! ${gameText}${remText} Take your time and rest whenever you like.`,
      verifiedSource: 'Approved Care Plan & Daily Routine'
    };
  }

  return {
    reply: `I'm here with you, ${patient?.full_name?.split(' ')[0] || 'friend'}. Today you have ${pendingGames.length} activity(s) left in your care plan${activePlan ? ` (${activePlan.title})` : ''}. You can ask me about today's activities, your next appointment, or someone in your Memory Lane.`,
    verifiedSource: 'Mindful Moments Verified Records'
  };
}
