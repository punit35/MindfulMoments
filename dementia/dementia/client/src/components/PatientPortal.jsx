import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  Home,
  Images,
  LogOut,
  MessageCircleHeart,
  Play,
  Send,
  Sprout,
  Trophy,
  Volume2
} from 'lucide-react';
import { apiFetch, ALL_LANGUAGES, formatDateTime } from '../api';
import { PATIENT_TRANSLATIONS, speakText } from '../translations';
import CognitiveGames from './CognitiveGames';
import VirtualGarden from './VirtualGarden';

const COMPANION_QUESTIONS = [
  'What should I do today?',
  'What activities do I have?',
  'When is my next appointment?',
  'Who is this person in my memory book?',
  'Can you remind me about my activities?'
];

export default function PatientPortal({ user, onLogout }) {
  const [tab, setTab] = useState('home'); // home | memory | garden | routine | progress | companion | settings
  const [homeData, setHomeData] = useState(null);
  const [memoryData, setMemoryData] = useState(null);
  const [activeGame, setActiveGame] = useState(null);
  const [now, setNow] = useState(new Date());
  const [banner, setBanner] = useState('');
  const [watering, setWatering] = useState(false);

  // Companion chat
  const [companionInput, setCompanionInput] = useState('');
  const [companionLog, setCompanionLog] = useState([]);

  // Memory Lane quiz state
  const [quizAnswers, setQuizAnswers] = useState({});

  // Accessibility prefs
  const [prefs, setPrefs] = useState({
    language: user.preferred_language || 'English',
    largeText: true,
    largeButtons: true,
    highContrast: false,
    textToSpeech: true,
    voiceNavigation: false,
    simplifiedScreen: false,
    caregiverAssisted: false
  });

  async function loadHome() {
    try {
      const res = await apiFetch('/patient/home');
      setHomeData(res);
      if (res.patient?.accessibility_prefs) {
        setPrefs((prev) => ({ ...prev, ...res.patient.accessibility_prefs, language: res.patient.preferred_language || prev.language }));
      }
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function loadMemoryLane() {
    try {
      const res = await apiFetch('/patient/memory-lane');
      setMemoryData(res);
    } catch (err) {
      setBanner(err.message);
    }
  }

  useEffect(() => {
    loadHome();
    loadMemoryLane();
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  async function handleGameComplete(payload) {
    try {
      await apiFetch('/patient/games/session', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setActiveGame(null);
      setBanner('Great job! Your progress and Virtual Garden have been updated.');
      loadHome();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleWaterGarden() {
    setWatering(true);
    try {
      await apiFetch('/patient/garden/water', { method: 'POST' });
      loadHome();
    } catch (err) {
      setBanner(err.message);
    } finally {
      setWatering(false);
    }
  }

  async function handleToggleReminder(reminderId) {
    try {
      await apiFetch(`/patient/routines/${reminderId}/toggle`, { method: 'PATCH' });
      loadHome();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleMemoryDecision(memoryId, status) {
    try {
      await apiFetch(`/patient/memories/${memoryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      loadMemoryLane();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleSavePrefs(updatedPrefs) {
    setPrefs(updatedPrefs);
    try {
      await apiFetch('/patient/accessibility', {
        method: 'PUT',
        body: JSON.stringify(updatedPrefs)
      });
      setBanner('Settings saved.');
      loadHome();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function askCompanion(text) {
    const q = (text || companionInput).trim();
    if (!q) return;
    setCompanionInput('');
    setCompanionLog((prev) => [...prev, { role: 'patient', text: q }]);
    try {
      const res = await apiFetch('/patient/companion', {
        method: 'POST',
        body: JSON.stringify({ question: q })
      });
      setCompanionLog((prev) => [...prev, { role: 'ai', text: res.reply, source: res.verifiedSource }]);
      if (prefs.textToSpeech) speakText(res.reply, prefs.language);
    } catch (err) {
      setCompanionLog((prev) => [...prev, { role: 'ai', text: err.message }]);
    }
  }

  const lang = prefs.language || 'English';
  const t = PATIENT_TRANSLATIONS[lang] || PATIENT_TRANSLATIONS.English;
  const hour = now.getHours();
  const greeting = hour < 12 ? t.morning : hour < 17 ? t.afternoon : t.evening;
  const dateLabel = now.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' });
  const timeLabel = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const prescribedGames = (homeData?.assignedGames || []).filter((g) => !g.is_optional);
  const optionalGames = (homeData?.assignedGames || []).filter((g) => g.is_optional);
  const completedCount = prescribedGames.filter((g) => g.completedToday).length;

  const portalClasses = [
    'patient-portal',
    prefs.largeText ? 'a11y-large-text' : '',
    prefs.largeButtons ? 'a11y-large-buttons' : '',
    prefs.highContrast ? 'a11y-high-contrast' : ''
  ].join(' ');

  return (
    <div className={portalClasses}>
      {/* Calm Patient Header */}
      <header style={{ background: '#ffffff', borderBottom: '1px solid #e4ddd0', padding: '14px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#2d6a4f' }} />
          <span className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>MINDFUL MOMENTS · PATIENT HOME</span>
          {prefs.caregiverAssisted && <span className="pill pill-amber">Caregiver-Assisted Mode</span>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 145 }}
            value={lang}
            onChange={(e) => handleSavePrefs({ ...prefs, language: e.target.value })}
            aria-label="Language"
          >
            {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <button className="btn btn-light btn-sm" onClick={() => speakText(`${greeting}! ${t.subtitle}`, lang)}>
            <Volume2 size={15} /> {t.listen}
          </button>
          <button className="btn btn-light btn-sm" onClick={onLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </header>

      {/* Simple Large Navigation Tabs */}
      {!activeGame && (
        <nav style={{ maxWidth: 1120, margin: '18px auto 0', padding: '0 20px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'home', label: 'Home', icon: Home },
            { id: 'memory', label: 'Memory Lane', icon: Images },
            { id: 'garden', label: 'My Garden', icon: Sprout },
            { id: 'companion', label: 'Voice Helper', icon: MessageCircleHeart },
            ...(!prefs.simplifiedScreen
              ? [
                  { id: 'routine', label: 'Daily Routine', icon: Clock },
                  { id: 'progress', label: 'My Progress', icon: Trophy }
                ]
              : []),
            { id: 'settings', label: 'Accessibility', icon: Accessibility }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`btn ${tab === item.id ? 'btn-sage' : 'btn-light'}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={17} /> {item.label}
              </button>
            );
          })}
        </nav>
      )}

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '20px 20px 56px' }}>
        {banner && (
          <div className="pill pill-sage" style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 15 }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>×</button>
          </div>
        )}

        {/* Active Playable Cognitive Game */}
        {activeGame && (
          <CognitiveGames
            game={activeGame}
            language={lang}
            onComplete={handleGameComplete}
            onSkip={handleGameComplete}
            onCancel={() => setActiveGame(null)}
          />
        )}

        {/* A. PATIENT HOME DASHBOARD */}
        {!activeGame && tab === 'home' && homeData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* Welcome Card */}
            <div className="patient-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 18 }}>
              <div>
                <div style={{ fontSize: 14, color: '#5c5a54', fontWeight: 600 }}>
                  {dateLabel} · {timeLabel}
                </div>
                <h1 style={{ fontSize: 34, margin: '6px 0 6px' }}>
                  {greeting}, {homeData.patient.full_name.split(' ')[0]}!
                </h1>
                <p style={{ margin: 0, fontSize: 17, color: '#4c4b47' }}>{t.subtitle}</p>
              </div>

              <div style={{ background: '#f2f7f3', border: '1.5px solid #c6dfc9', borderRadius: 14, padding: '16px 24px', textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#2d6a4f' }}>{t.carePlan.toUpperCase()}</div>
                <div className="font-display" style={{ fontSize: 44, lineHeight: 1.05, color: '#1b4332' }}>
                  {completedCount} / {prescribedGames.length}
                </div>
                <div style={{ fontSize: 13, color: '#3b5d47' }}>Activities today</div>
              </div>
            </div>

            {/* Today's Prescribed Activities */}
            <div className="patient-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 24 }}>{t.todayActivities}</h2>
                {homeData.activePlan && (
                  <span className="pill pill-stone">{homeData.activePlan.title}</span>
                )}
              </div>

              {homeData.activePlan?.instructions && (
                <div style={{ background: '#faf7f0', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 15, color: '#3e3d38' }}>
                  <strong>Gentle Note:</strong> {homeData.activePlan.instructions}
                </div>
              )}

              {prescribedGames.length === 0 ? (
                <p style={{ fontSize: 16, color: '#5c5a54' }}>
                  No active care-plan activities right now. Enjoy your Memory Lane or Virtual Garden!
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                  {prescribedGames.map((g) => (
                    <div
                      key={g.id}
                      style={{
                        border: '1.5px solid',
                        borderColor: g.completedToday ? '#8ecae6' : '#e0d9cb',
                        background: g.completedToday ? '#f2f9f5' : '#ffffff',
                        borderRadius: 14,
                        padding: 18,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 14
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span className={`pill ${g.completedToday ? 'pill-sage' : 'pill-amber'}`}>
                            {g.completedToday ? t.done : t.pending}
                          </span>
                          <span style={{ fontSize: 12.5, color: '#5c5a54' }}>{g.duration_min} mins · Doctor prescribed</span>
                        </div>
                        <h3 style={{ margin: '0 0 6px', fontSize: 21 }}>{g.game_title}</h3>
                        <p style={{ margin: 0, fontSize: 14, color: '#5c5a54' }}>
                          {g.custom_notes || 'Calm guided cognitive exercise.'}
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          className={`btn ${g.completedToday ? 'btn-light' : 'btn-sage'}`}
                          style={{ flex: 1 }}
                          onClick={() => setActiveGame(g)}
                        >
                          <Play size={16} /> {g.completedToday ? 'Play Again' : t.start}
                        </button>
                        <button
                          className="btn btn-light"
                          onClick={() => speakText(`${g.game_title}. ${g.duration_min} minutes. ${g.custom_notes || ''}`, lang)}
                          aria-label="Listen"
                        >
                          <Volume2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {optionalGames.length > 0 && !prefs.simplifiedScreen && (
                <div style={{ marginTop: 20 }}>
                  <h4 style={{ margin: '0 0 10px', color: '#5c5a54' }}>Optional Warm-up Activities</h4>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {optionalGames.map((g) => (
                      <button key={g.id} className="btn btn-light" onClick={() => setActiveGame(g)}>
                        <Play size={14} /> {g.game_title} ({g.duration_min}m)
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Quick Cards: Virtual Garden + Reminders + Voice Companion */}
            {!prefs.simplifiedScreen && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
                <div className="patient-card" style={{ background: '#f2f7f3' }}>
                  <Sprout size={24} color="#2d6a4f" />
                  <h3 style={{ margin: '8px 0 4px', fontSize: 22 }}>{t.gardenTitle}</h3>
                  <p style={{ margin: '0 0 14px', fontSize: 15, color: '#455a4c' }}>{t.gardenHint}</p>
                  <button className="btn btn-sage" onClick={() => setTab('garden')}>Open My Garden</button>
                </div>

                <div className="patient-card">
                  <Calendar size={24} color="#b86e20" />
                  <h3 style={{ margin: '8px 0 6px', fontSize: 22 }}>Important Reminders</h3>
                  {homeData.reminders.slice(0, 3).map((r) => (
                    <div key={r.id} style={{ fontSize: 14.5, padding: '4px 0', color: '#3f3d38' }}>
                      • <strong>{r.time_label}</strong> — {r.title}
                    </div>
                  ))}
                  {homeData.upcomingAppointments[0] && (
                    <div style={{ marginTop: 8, fontSize: 13.5, color: '#25587a', fontWeight: 600 }}>
                      Next doctor visit: {formatDateTime(homeData.upcomingAppointments[0].scheduled_for)}
                    </div>
                  )}
                </div>

                <div className="patient-card" style={{ background: '#faf5ec' }}>
                  <MessageCircleHeart size={24} color="#c84b31" />
                  <h3 style={{ margin: '8px 0 4px', fontSize: 22 }}>AI Memory Companion</h3>
                  <p style={{ margin: '0 0 14px', fontSize: 15, color: '#5c4e3e' }}>
                    Ask about today's plan, appointments, or people in your Memory Lane.
                  </p>
                  <button className="btn btn-dark" onClick={() => setTab('companion')}>Talk to Companion</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* D. AI-POWERED MEMORY LANE */}
        {!activeGame && tab === 'memory' && memoryData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {memoryData.pendingMemories.length > 0 && (
              <div className="patient-card" style={{ borderColor: '#d99b26' }}>
                <h3 style={{ margin: '0 0 10px' }}>New Family Memories Waiting for Your Approval</h3>
                {memoryData.pendingMemories.map((m) => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #eee', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <strong>{m.person_name} ({m.relationship})</strong> — {m.place}
                      <div style={{ fontSize: 14, color: '#555' }}>{m.story_text}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-sage btn-sm" onClick={() => handleMemoryDecision(m.id, 'approved')}>Add to My Memory Lane</button>
                      <button className="btn btn-light btn-sm" onClick={() => handleMemoryDecision(m.id, 'rejected')}>Not Now</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="patient-card">
              <h2 style={{ margin: '0 0 14px', fontSize: 26 }}>My Family Memory Lane</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
                {memoryData.approvedMemories.map((m) => (
                  <div key={m.id} style={{ border: '1px solid #e0d9cb', borderRadius: 14, overflow: 'hidden', background: '#fff' }}>
                    {m.photo_url && (
                      <img src={m.photo_url} alt={m.person_name} style={{ width: '100%', height: 210, objectFit: 'cover', display: 'block' }} />
                    )}
                    <div style={{ padding: 16 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0, fontSize: 20 }}>{m.person_name}</h3>
                        <span className="pill pill-amber">{m.relationship}</span>
                      </div>
                      <div style={{ fontSize: 13, color: '#6b675f', margin: '4px 0 8px' }}>{m.place}</div>
                      <p style={{ fontSize: 15, lineHeight: 1.5, margin: '0 0 12px' }}>{m.story_text}</p>
                      {m.voice_note_text && (
                        <button
                          className="btn btn-light btn-sm"
                          onClick={() => speakText(`${m.person_name}. ${m.voice_note_text}`, lang)}
                        >
                          <Volume2 size={14} /> Play Family Voice Note
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Memory Intelligence Personalized Photo Recognition Activity */}
            {memoryData.activities.length > 0 && (
              <div className="patient-card">
                <h2 style={{ margin: '0 0 14px', fontSize: 24 }}>Personalized Memory Prompts</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                  {memoryData.activities.map((act) => {
                    const picked = quizAnswers[act.id];
                    const isCorrect = picked === act.correct_answer;
                    return (
                      <div key={act.id} style={{ border: '1px solid #e0d9cb', borderRadius: 12, padding: 16 }}>
                        {act.photo_url && (
                          <img src={act.photo_url} alt="Memory" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 8, marginBottom: 10 }} />
                        )}
                        <p style={{ fontWeight: 600, fontSize: 16, margin: '0 0 10px' }}>{act.prompt_text}</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {act.options.map((opt) => (
                            <button
                              key={opt}
                              className={`btn ${picked === opt ? (isCorrect ? 'btn-sage' : 'btn-accent') : 'btn-light'}`}
                              onClick={() => setQuizAnswers({ ...quizAnswers, [act.id]: opt })}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                        {picked && (
                          <p style={{ marginTop: 10, fontWeight: 600, color: isCorrect ? '#2d6a4f' : '#b86e20' }}>
                            {isCorrect ? `Yes! That is ${act.correct_answer}.` : `Good try! This memory is with ${act.correct_answer}.`}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* E. VIRTUAL GARDEN THERAPY */}
        {!activeGame && tab === 'garden' && homeData && (
          <VirtualGarden garden={homeData.garden} onWater={handleWaterGarden} watering={watering} />
        )}

        {/* C. AI MEMORY COMPANION */}
        {!activeGame && tab === 'companion' && (
          <div className="patient-card">
            <h2 style={{ margin: '0 0 6px', fontSize: 26 }}>AI Memory Companion</h2>
            <p style={{ margin: '0 0 14px', fontSize: 15, color: '#5c5a54' }}>
              I only share verified information saved in your Mindful Moments schedule and Memory Lane.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {COMPANION_QUESTIONS.map((q) => (
                <button key={q} className="btn btn-light" onClick={() => askCompanion(q)}>{q}</button>
              ))}
            </div>
            <div style={{ background: '#faf7f0', borderRadius: 12, padding: 16, minHeight: 200, display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              {companionLog.length === 0 ? (
                <div style={{ color: '#6b675f', fontSize: 15 }}>Tap any question above or type your own below.</div>
              ) : (
                companionLog.map((m, i) => (
                  <div
                    key={i}
                    style={{
                      alignSelf: m.role === 'patient' ? 'flex-end' : 'flex-start',
                      background: m.role === 'patient' ? '#2d6a4f' : '#ffffff',
                      color: m.role === 'patient' ? '#ffffff' : '#16181c',
                      border: m.role === 'patient' ? 'none' : '1px solid #dfd8c8',
                      padding: '12px 16px',
                      borderRadius: 12,
                      maxWidth: '85%',
                      fontSize: 16
                    }}
                  >
                    {m.text}
                    {m.source && <div style={{ fontSize: 11.5, color: '#7a7770', marginTop: 4 }}>Verified from: {m.source}</div>}
                  </div>
                ))
              )}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); askCompanion(); }} style={{ display: 'flex', gap: 10 }}>
              <input className="input" placeholder="Ask a gentle question..." value={companionInput} onChange={(e) => setCompanionInput(e.target.value)} />
              <button className="btn btn-sage" type="submit"><Send size={16} /> Ask</button>
            </form>
          </div>
        )}

        {/* F. DAILY ROUTINE ASSISTANT */}
        {!activeGame && tab === 'routine' && homeData && (
          <div className="patient-card">
            <h2 style={{ margin: '0 0 14px', fontSize: 26 }}>Daily Routine Assistant</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {homeData.reminders.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: '1px solid #e0d9cb',
                    background: r.completed_today ? '#f2f7f3' : '#fff'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>{r.time_label} — {r.title}</div>
                    <div style={{ fontSize: 13, color: '#6b675f' }}>{r.category.toUpperCase()} · {r.approved_by}</div>
                  </div>
                  <button className={`btn ${r.completed_today ? 'btn-sage' : 'btn-light'}`} onClick={() => handleToggleReminder(r.id)}>
                    <CheckCircle2 size={17} /> {r.completed_today ? 'Done Today' : 'Mark Done'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* G. SIMPLIFIED PATIENT PROGRESS */}
        {!activeGame && tab === 'progress' && homeData && (
          <div className="patient-card">
            <h2 style={{ margin: '0 0 8px', fontSize: 26 }}>My Activity Progress</h2>
            <p style={{ fontSize: 16, color: '#2d6a4f', fontWeight: 600, marginBottom: 18 }}>
              <Heart size={16} style={{ verticalAlign: 'middle' }} /> Every step you take keeps your mind active and your garden blooming!
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 20 }}>
              <div className="card">
                <div style={{ fontSize: 13, color: '#6b675f' }}>Activities Completed</div>
                <div className="font-display" style={{ fontSize: 42 }}>{homeData.recentCompleted.length}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 13, color: '#6b675f' }}>Garden Growth Stage</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>{homeData.garden?.stage || 'Seedling Patch'}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 13, color: '#6b675f' }}>Active Garden Days</div>
                <div className="font-display" style={{ fontSize: 42 }}>{homeData.garden?.active_days || 1}</div>
              </div>
            </div>
            <h3 style={{ margin: '0 0 10px' }}>Recently Completed Activities</h3>
            {homeData.recentCompleted.map((item) => (
              <div key={item.id} style={{ padding: '10px 0', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>{item.game_key.replace(/_/g, ' ')}</span>
                <span style={{ color: '#6b675f' }}>{formatDateTime(item.played_at)}</span>
              </div>
            ))}
          </div>
        )}

        {/* H. PATIENT ACCESSIBILITY SETTINGS */}
        {!activeGame && tab === 'settings' && (
          <div className="patient-card">
            <h2 style={{ margin: '0 0 16px', fontSize: 26 }}>Accessibility & Language Settings</h2>
            <div style={{ marginBottom: 18, maxWidth: 320 }}>
              <label style={{ fontWeight: 700, display: 'block', marginBottom: 6 }}>Preferred Language (12 Languages)</label>
              <select className="select" value={prefs.language} onChange={(e) => handleSavePrefs({ ...prefs, language: e.target.value })}>
                {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {[
                { key: 'largeText', label: 'Large Text' },
                { key: 'largeButtons', label: 'Large Touch Buttons' },
                { key: 'highContrast', label: 'High Contrast Mode' },
                { key: 'textToSpeech', label: 'Text-to-Speech Read Aloud' },
                { key: 'voiceNavigation', label: 'Voice Navigation Prompts' },
                { key: 'simplifiedScreen', label: 'Simplified Home Screen' },
                { key: 'caregiverAssisted', label: 'Caregiver-Assisted Mode' }
              ].map((opt) => (
                <label
                  key={opt.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: 14,
                    border: '1.5px solid #dfd8c8',
                    borderRadius: 10,
                    cursor: 'pointer',
                    fontWeight: 600
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[opt.key])}
                    onChange={(e) => handleSavePrefs({ ...prefs, [opt.key]: e.target.checked })}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
