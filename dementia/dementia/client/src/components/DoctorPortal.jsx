import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Sprout,
  UserPlus,
  Users
} from 'lucide-react';
import { apiFetch, ALL_LANGUAGES, COGNITIVE_DOMAINS, GAMES_CATALOG, formatDate, formatDateTime } from '../api';
import CognitiveCharts from './CognitiveCharts';

const COPILOT_PROMPTS = [
  "Summarize this patient's last 30 days.",
  'Which cognitive activities need more attention?',
  'Compare the previous care plan with the current one.',
  'Prepare a weekly progress summary.',
  'Suggest suitable activities for the next care plan.',
  'Show incomplete prescribed activities.',
  'Prepare questions for the next patient review.'
];

export default function DoctorPortal({ user, onLogout }) {
  const [nav, setNav] = useState('overview'); // overview | patients | analytics | ai | careplans | followups | copilot | reports
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [patientTab, setPatientTab] = useState('profile'); // profile|medical|cognitive|games|ai|plans|notes|followups|journey
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  // Add patient modal
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newPatient, setNewPatient] = useState({
    full_name: '',
    age: 72,
    gender: 'Female',
    preferred_language: 'English',
    medical_background: '',
    initial_assessment: '',
    emergency_contact: ''
  });

  // Edit profile state
  const [editProfile, setEditProfile] = useState(null);

  // Care Plan Creator state
  const [planForm, setPlanForm] = useState({
    title: 'Personalized Cognitive Support Plan',
    duration_days: 14,
    instructions: 'Complete activities calmly in the morning. Take short breaks whenever needed.',
    selectedDomains: ['memory', 'attention'],
    games: [
      { game_key: 'memory_match', game_title: 'Memory Match', cognitive_domain: 'memory', difficulty: 'gentle', duration_min: 8, repetitions: 1, daily_frequency: 1, is_optional: false },
      { game_key: 'focus_finder', game_title: 'Focus Finder', cognitive_domain: 'attention', difficulty: 'gentle', duration_min: 5, repetitions: 1, daily_frequency: 1, is_optional: false }
    ]
  });

  // Notes, Followups, AI review, Copilot
  const [noteText, setNoteText] = useState('');
  const [followupForm, setFollowupForm] = useState({ scheduled_for: '', reason: '', notes: '' });
  const [reviewReasons, setReviewReasons] = useState({});
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotMessages, setCopilotMessages] = useState([]);
  const [obsReply, setObsReply] = useState({});

  async function loadOverview() {
    setLoading(true);
    try {
      const data = await apiFetch('/doctor/overview');
      setOverview(data);
      if (!selectedPatientId && data.patients?.length > 0) {
        setSelectedPatientId(data.patients[0].id);
      }
    } catch (err) {
      setBanner(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadPatientWorkspace(pid) {
    if (!pid) return;
    try {
      const data = await apiFetch(`/doctor/patients/${pid}`);
      setWorkspace(data);
      setEditProfile({
        full_name: data.patient.full_name,
        age: data.patient.age,
        gender: data.patient.gender,
        preferred_language: data.patient.preferred_language,
        medical_background: data.patient.medical_background,
        initial_assessment: data.patient.initial_assessment,
        emergency_contact: data.patient.emergency_contact
      });
    } catch (err) {
      setBanner(err.message);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (selectedPatientId) {
      loadPatientWorkspace(selectedPatientId);
    }
  }, [selectedPatientId]);

  function openPatient(pid, tab = 'profile') {
    setSelectedPatientId(pid);
    setPatientTab(tab);
    setNav('patients');
  }

  async function handleCreatePatient(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/doctor/patients', {
        method: 'POST',
        body: JSON.stringify(newPatient)
      });
      setShowAddPatient(false);
      setNewPatient({ full_name: '', age: 72, gender: 'Female', preferred_language: 'English', medical_background: '', initial_assessment: '', emergency_contact: '' });
      setBanner(`Patient ${res.patient.full_name} (${res.patient.patient_code}) registered. Login: ${res.loginEmail}`);
      await loadOverview();
      openPatient(res.patient.id, 'profile');
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}`, {
        method: 'PUT',
        body: JSON.stringify(editProfile)
      });
      setBanner('Patient profile updated.');
      loadPatientWorkspace(selectedPatientId);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleReviewRecommendation(recId, status, addToCarePlan = false) {
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/recommendations/${recId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          doctor_reason: reviewReasons[recId] || `Doctor marked as ${status}`,
          addToCarePlan
        })
      });
      setBanner(`Recommendation ${status}${addToCarePlan ? ' and applied to active care plan' : ''}.`);
      loadPatientWorkspace(selectedPatientId);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handlePublishPlan(e) {
    e.preventDefault();
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/care-plans`, {
        method: 'POST',
        body: JSON.stringify(planForm)
      });
      setBanner('Care plan published and immediately synced to Patient Portal.');
      loadPatientWorkspace(selectedPatientId);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handlePlanLifecycle(planId, status) {
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/care-plans/${planId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      setBanner(`Care plan status updated to ${status}.`);
      loadPatientWorkspace(selectedPatientId);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: noteText, note_type: 'review' })
      });
      setNoteText('');
      loadPatientWorkspace(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleScheduleFollowup(e) {
    e.preventDefault();
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/followups`, {
        method: 'POST',
        body: JSON.stringify(followupForm)
      });
      setFollowupForm({ scheduled_for: '', reason: '', notes: '' });
      setBanner('Follow-up scheduled and family notified.');
      loadPatientWorkspace(selectedPatientId);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleCopilotAsk(questionText) {
    const q = (questionText || copilotInput).trim();
    if (!q || !selectedPatientId) return;
    setCopilotInput('');
    setCopilotMessages((prev) => [...prev, { role: 'doctor', text: q }]);
    try {
      const res = await apiFetch(`/doctor/patients/${selectedPatientId}/copilot`, {
        method: 'POST',
        body: JSON.stringify({ question: q })
      });
      setCopilotMessages((prev) => [...prev, { role: 'ai', text: res.answer, groundedIn: res.groundedIn }]);
    } catch (err) {
      setCopilotMessages((prev) => [...prev, { role: 'ai', text: `Error: ${err.message}` }]);
    }
  }

  async function handleReviewObservation(obsId) {
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/observations/${obsId}/review`, {
        method: 'POST',
        body: JSON.stringify({ doctor_response: obsReply[obsId] || 'Noted and reviewed by doctor.' })
      });
      loadPatientWorkspace(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleMemoryApproval(memoryId, status) {
    try {
      await apiFetch(`/doctor/patients/${selectedPatientId}/memories/${memoryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      loadPatientWorkspace(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  function exportReport() {
    if (!workspace) return;
    const { patient, cognitiveMetrics, carePlans, engagement, caregiverAnalysis } = workspace;
    const lines = [
      `MINDFUL MOMENTS — PATIENT PROGRESS REPORT`,
      `Generated: ${new Date().toLocaleString()}`,
      `Doctor: ${user.name} (${user.department})`,
      `Patient: ${patient.full_name} (${patient.patient_code}), Age ${patient.age}, Language: ${patient.preferred_language}`,
      ``,
      `IMPORTANT: Cognitive indicators below reflect app-based game performance, not a clinical dementia diagnosis.`,
      ``,
      `COGNITIVE ACTIVITY INDICATORS:`,
      ...cognitiveMetrics.map((m) => ` - ${m.domain}: Current ${Math.round(m.current_score)}% (Prev ${Math.round(m.previous_score)}%), Avg Response ${(m.avg_response_ms / 1000).toFixed(1)}s, Completed ${m.activities_completed}`),
      ``,
      `ENGAGEMENT SUMMARY:`,
      ` - Completed Sessions: ${engagement.completedSessions}/${engagement.totalSessions} (${engagement.completionRate}%)`,
      ` - Virtual Garden Stage: ${engagement.gardenStage} (${engagement.gardenActiveDays} active days)`,
      ``,
      `CARE PLANS (${carePlans.length}):`,
      ...carePlans.map((p) => ` - v${p.version} ${p.title} [${p.status}] (${p.start_date} to ${p.end_date})`),
      ``,
      `CAREGIVER OBSERVATION HIGHLIGHTS (Subjective Reports):`,
      ...caregiverAnalysis.summaryHighlights.map((h) => ` - ${h}`)
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${patient.patient_code}_progress_report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleGameInPlan(gameMeta) {
    const exists = planForm.games.find((g) => g.game_key === gameMeta.key);
    if (exists) {
      setPlanForm({ ...planForm, games: planForm.games.filter((g) => g.game_key !== gameMeta.key) });
    } else {
      setPlanForm({
        ...planForm,
        games: [
          ...planForm.games,
          {
            game_key: gameMeta.key,
            game_title: gameMeta.title,
            cognitive_domain: gameMeta.domain,
            difficulty: 'gentle',
            duration_min: gameMeta.defaultDuration,
            repetitions: 1,
            daily_frequency: 1,
            is_optional: false
          }
        ]
      });
    }
  }

  const filteredPatients = (overview?.patients || []).filter(
    (p) =>
      p.full_name.toLowerCase().includes(search.toLowerCase()) ||
      p.patient_code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="portal-shell">
      {/* Sidebar */}
      <aside className="portal-sidebar">
        <div style={{ padding: '4px 8px 18px', borderBottom: '1px solid var(--border-dark)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 9, height: 9, background: 'var(--accent-terracotta)' }} />
            <span className="font-display" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.04em' }}>
              MINDFUL MOMENTS
            </span>
          </div>
          <div className="font-mono" style={{ fontSize: 10.5, color: '#9c968b', marginTop: 4 }}>
            DOCTOR PORTAL · CONTROL HUB
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 16, flex: 1 }}>
          {[
            { id: 'overview', label: 'Doctor Overview', icon: LayoutDashboard },
            { id: 'patients', label: 'Patient Management', icon: Users },
            { id: 'analytics', label: 'Cognitive Analytics', icon: Activity },
            { id: 'ai', label: 'AI Recommendations', icon: Brain },
            { id: 'careplans', label: 'Care Plan Creator', icon: ClipboardList },
            { id: 'copilot', label: 'AI Doctor Copilot', icon: Sparkles },
            { id: 'followups', label: 'Follow-up Schedule', icon: Calendar },
            { id: 'reports', label: 'Reports & Export', icon: FileText }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`sidebar-nav-btn ${nav === item.id ? 'active' : ''}`}
                onClick={() => {
                  setNav(item.id);
                  if (item.id === 'analytics') setPatientTab('cognitive');
                  if (item.id === 'ai') setPatientTab('ai');
                  if (item.id === 'careplans') setPatientTab('plans');
                  if (item.id === 'followups') setPatientTab('followups');
                }}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid var(--border-dark)', paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{user.name}</div>
          <div style={{ fontSize: 11, color: '#9c968b', marginBottom: 10 }}>{user.department}</div>
          <button className="btn btn-light btn-sm" style={{ width: '100%' }} onClick={onLogout}>
            <LogOut size={13} /> Switch / Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="portal-main">
        {/* Top context bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              AUTHORIZED CLINICAL MANAGEMENT · NON-DIAGNOSTIC AI SUPPORT
            </div>
            <h1 className="font-display" style={{ fontSize: 40, margin: 0, lineHeight: 1 }}>
              {nav === 'overview' && 'DOCTOR DASHBOARD'}
              {nav === 'patients' && (workspace ? `${workspace.patient.full_name} (${workspace.patient.patient_code})` : 'PATIENT MANAGEMENT')}
              {nav === 'analytics' && 'COGNITIVE PROGRESS & ANALYTICS'}
              {nav === 'ai' && 'AI PATIENT ANALYSIS & DIFFICULTY DETECTION'}
              {nav === 'careplans' && 'PERSONALIZED CARE PLAN CREATOR'}
              {nav === 'copilot' && 'AI DOCTOR COPILOT'}
              {nav === 'followups' && 'FOLLOW-UP SCHEDULE'}
              {nav === 'reports' && 'CLINICAL PROGRESS REPORTS'}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {overview?.patients?.length > 0 && nav !== 'overview' && (
              <select
                className="select"
                style={{ width: 240 }}
                value={selectedPatientId || ''}
                onChange={(e) => setSelectedPatientId(Number(e.target.value))}
              >
                {overview.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.patient_code})
                  </option>
                ))}
              </select>
            )}
            <button className="btn btn-dark btn-sm" onClick={() => setShowAddPatient(true)}>
              <UserPlus size={14} /> Add Patient
            </button>
          </div>
        </div>

        {banner && (
          <div className="pill pill-sage" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 6, marginBottom: 16 }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>×</button>
          </div>
        )}

        {loading && !overview ? (
          <div className="card">Loading clinical workspace...</div>
        ) : null}

        {/* A. OVERVIEW */}
        {nav === 'overview' && overview && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div className="kpi-grid">
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>TOTAL PATIENTS</span>
                <div className="kpi-value">{overview.stats.totalPatients}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>ACTIVE CARE PLANS</span>
                <div className="kpi-value" style={{ color: 'var(--accent-sage)' }}>{overview.stats.activeCarePlans}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>AI REVIEWS DUE</span>
                <div className="kpi-value" style={{ color: 'var(--accent-amber)' }}>{overview.stats.reviewsDue}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>OPEN ALERTS</span>
                <div className="kpi-value" style={{ color: 'var(--accent-terracotta)' }}>{overview.stats.openAlerts}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              {/* Patients requiring review */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Patients Requiring Doctor Review</h3>
                  <AlertTriangle size={16} color="var(--accent-terracotta)" />
                </div>
                {overview.patientsNeedingReview.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)', fontSize: 13 }}>No open review alerts.</p>
                ) : (
                  overview.patientsNeedingReview.map((item, idx) => (
                    <div key={idx} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.full_name} <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{item.patient_code}</span></div>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{item.alert_title}</div>
                      </div>
                      <button className="btn btn-dark btn-sm" onClick={() => openPatient(item.id, 'ai')}>Review</button>
                    </div>
                  ))
                )}
              </div>

              {/* Recently generated AI observations */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Recent AI Observations</h3>
                  <Brain size={16} color="var(--accent-amber)" />
                </div>
                {overview.recentAiObservations.slice(0, 4).map((rec) => (
                  <div key={rec.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>{rec.full_name}</strong>
                      <span className={`pill ${rec.status === 'pending' ? 'pill-amber' : 'pill-sage'}`}>{rec.status}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3 }}>{rec.title}</div>
                  </div>
                ))}
              </div>

              {/* Patients with missed activities */}
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Patients With Missed / Skipped Activities</h3>
                {overview.missedActivityPatients.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)', fontSize: 13 }}>All scheduled sessions completed.</p>
                ) : (
                  overview.missedActivityPatients.map((m) => (
                    <div key={m.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.full_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{m.skipped_count} skipped · last {formatDate(m.last_skipped)}</div>
                      </div>
                      <button className="btn btn-light btn-sm" onClick={() => openPatient(m.id, 'games')}>Inspect</button>
                    </div>
                  ))
                )}
              </div>

              {/* Upcoming appointments */}
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Upcoming Follow-up Reviews</h3>
                {overview.upcomingAppointments.map((a) => (
                  <div key={a.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{a.full_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{a.reason}</div>
                    </div>
                    <span className="pill pill-sky">{formatDateTime(a.scheduled_for)}</span>
                  </div>
                ))}
              </div>

              {/* Recently completed care plans */}
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Recently Completed Care Plans</h3>
                {overview.recentCompletedPlans.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)', fontSize: 13 }}>No recently completed plans.</p>
                ) : (
                  overview.recentCompletedPlans.map((cp) => (
                    <div key={cp.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{cp.full_name} — {cp.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{cp.start_date} → {cp.end_date}</div>
                      </div>
                      <button className="btn btn-light btn-sm" onClick={() => openPatient(cp.patient_id, 'plans')}>Renew</button>
                    </div>
                  ))
                )}
              </div>

              {/* Recent patient activity */}
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Recent Patient Activity</h3>
                {overview.recentActivity.slice(0, 5).map((act) => (
                  <div key={act.id} style={{ padding: '8px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>
                      <strong>{act.full_name}</strong> · {act.game_key.replace(/_/g, ' ')}
                    </span>
                    <span className={`pill ${act.completed ? 'pill-sage' : 'pill-red'}`}>
                      {act.completed ? `${Math.round(act.accuracy)}%` : 'Skipped'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* B. PATIENT MANAGEMENT & 9-SECTION WORKSPACE */}
        {nav === 'patients' && overview && (
          <div style={{ display: 'grid', gridTemplateColumns: '290px 1fr', gap: 20, alignItems: 'start' }}>
            {/* Search & Authorized Patients List */}
            <div className="card" style={{ padding: 14 }}>
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--ink-muted)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 32 }}
                  placeholder="Search name or ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {filteredPatients.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPatientId(p.id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 6,
                      border: '1px solid',
                      borderColor: selectedPatientId === p.id ? 'var(--bg-obsidian)' : 'var(--border-hairline)',
                      background: selectedPatientId === p.id ? 'var(--bg-obsidian)' : '#fff',
                      color: selectedPatientId === p.id ? '#fff' : 'var(--ink-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.full_name}</div>
                    <div style={{ fontSize: 11.5, opacity: 0.78 }}>
                      {p.patient_code} · Age {p.age} · {p.preferred_language}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Individual Patient 9-Tab Workspace */}
            {workspace && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { id: 'profile', label: '1. Personal Profile' },
                    { id: 'medical', label: '2. Medical History' },
                    { id: 'cognitive', label: '3. Cognitive Progress' },
                    { id: 'games', label: '4. Game History' },
                    { id: 'ai', label: '5. AI Insights' },
                    { id: 'plans', label: '6. Care Plans' },
                    { id: 'notes', label: '7. Notes & Garden' },
                    { id: 'followups', label: '8. Follow-ups' },
                    { id: 'journey', label: '9. Patient Journey' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      className={`btn btn-sm ${patientTab === t.id ? 'btn-dark' : 'btn-light'}`}
                      onClick={() => setPatientTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {patientTab === 'profile' && editProfile && (
                  <form className="card" onSubmit={handleSaveProfile} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Full Name</label>
                      <input className="input" value={editProfile.full_name} onChange={(e) => setEditProfile({ ...editProfile, full_name: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Age</label>
                      <input className="input" type="number" value={editProfile.age} onChange={(e) => setEditProfile({ ...editProfile, age: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Preferred Language</label>
                      <select className="select" value={editProfile.preferred_language} onChange={(e) => setEditProfile({ ...editProfile, preferred_language: e.target.value })}>
                        {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Emergency Contact</label>
                      <input className="input" value={editProfile.emergency_contact} onChange={(e) => setEditProfile({ ...editProfile, emergency_contact: e.target.value })} />
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <strong>Assigned Caregivers:</strong>{' '}
                      {workspace.caregivers.length === 0
                        ? 'None linked'
                        : workspace.caregivers.map((c) => `${c.name} (${c.relationship}, consent: ${c.consent_status})`).join(', ')}
                    </div>
                    <div>
                      <button className="btn btn-dark" type="submit">Save Profile Changes</button>
                    </div>
                  </form>
                )}

                {patientTab === 'medical' && editProfile && (
                  <form className="card" onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Medical Background</label>
                      <textarea className="textarea" rows={4} value={editProfile.medical_background} onChange={(e) => setEditProfile({ ...editProfile, medical_background: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Initial Assessment</label>
                      <textarea className="textarea" rows={3} value={editProfile.initial_assessment} onChange={(e) => setEditProfile({ ...editProfile, initial_assessment: e.target.value })} />
                    </div>
                    <div>
                      <button className="btn btn-dark" type="submit">Update Medical Record</button>
                    </div>
                  </form>
                )}

                {patientTab === 'cognitive' && (
                  <CognitiveCharts metrics={workspace.cognitiveMetrics} sessions={workspace.gameSessions} />
                )}

                {patientTab === 'games' && (
                  <div className="card">
                    <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>All Recorded Game Sessions</h3>
                    <table className="table-clean">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Activity</th>
                          <th>Domain</th>
                          <th>Accuracy</th>
                          <th>Resp. Time</th>
                          <th>Mistakes / Hints</th>
                          <th>Fatigue</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workspace.gameSessions.map((s) => (
                          <tr key={s.id}>
                            <td>{formatDateTime(s.played_at)}</td>
                            <td style={{ fontWeight: 600 }}>{s.game_key.replace(/_/g, ' ')}</td>
                            <td>{s.cognitive_domain}</td>
                            <td>{s.completed ? `${Math.round(s.accuracy)}%` : '—'}</td>
                            <td>{s.avg_response_ms ? `${(s.avg_response_ms / 1000).toFixed(1)}s` : '—'}</td>
                            <td>{s.mistakes} / {s.hints_used}</td>
                            <td>{s.fatigue_level}</td>
                            <td>
                              <span className={`pill ${s.completed ? 'pill-sage' : 'pill-red'}`}>
                                {s.completed ? 'Completed' : 'Skipped'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {patientTab === 'ai' && renderAiSection()}
                {patientTab === 'plans' && renderCarePlanSection()}
                {patientTab === 'notes' && renderNotesAndGarden()}
                {patientTab === 'followups' && renderFollowups()}

                {patientTab === 'journey' && (
                  <div className="card">
                    <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Chronological Patient Journey</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {workspace.journey.map((ev) => (
                        <div key={ev.id} style={{ paddingLeft: 16, borderLeft: '3px solid var(--accent-terracotta)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 14 }}>{ev.title}</strong>
                            <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{formatDateTime(ev.created_at)}</span>
                          </div>
                          <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 2 }}>{ev.description}</div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>Actor: {ev.actor_name}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Standalone Shortcut Views from Sidebar */}
        {nav === 'analytics' && workspace && <CognitiveCharts metrics={workspace.cognitiveMetrics} sessions={workspace.gameSessions} />}
        {nav === 'ai' && workspace && renderAiSection()}
        {nav === 'careplans' && workspace && renderCarePlanSection()}
        {nav === 'followups' && workspace && renderFollowups()}
        {nav === 'copilot' && workspace && renderCopilot()}
        {nav === 'reports' && workspace && (
          <div className="card">
            <h3 style={{ margin: '0 0 8px' }}>Export Progress Report — {workspace.patient.full_name}</h3>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
              Generates an authorized summary covering cognitive activity indicators, adherence, Virtual Garden engagement, and caregiver observation highlights.
            </p>
            <button className="btn btn-dark" onClick={exportReport}>
              <Download size={15} /> Download Patient Progress Report (.txt)
            </button>
          </div>
        )}
      </main>

      {/* Add Patient Modal */}
      {showAddPatient && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'grid', placeItems: 'center', zIndex: 60, padding: 16 }}>
          <form className="card" onSubmit={handleCreatePatient} style={{ maxWidth: 500, width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ fontSize: 28, margin: 0 }}>REGISTER NEW PATIENT</h3>
              <button type="button" className="btn btn-light btn-sm" onClick={() => setShowAddPatient(false)}>Close</button>
            </div>
            <input className="input" placeholder="Full Name" value={newPatient.full_name} onChange={(e) => setNewPatient({ ...newPatient, full_name: e.target.value })} required />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <input className="input" type="number" placeholder="Age" value={newPatient.age} onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })} required />
              <select className="select" value={newPatient.gender} onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Unspecified">Unspecified</option>
              </select>
              <select className="select" value={newPatient.preferred_language} onChange={(e) => setNewPatient({ ...newPatient, preferred_language: e.target.value })}>
                {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <input className="input" placeholder="Emergency Contact" value={newPatient.emergency_contact} onChange={(e) => setNewPatient({ ...newPatient, emergency_contact: e.target.value })} />
            <textarea className="textarea" rows={3} placeholder="Medical Background" value={newPatient.medical_background} onChange={(e) => setNewPatient({ ...newPatient, medical_background: e.target.value })} />
            <textarea className="textarea" rows={2} placeholder="Initial Assessment" value={newPatient.initial_assessment} onChange={(e) => setNewPatient({ ...newPatient, initial_assessment: e.target.value })} />
            <button className="btn btn-dark" type="submit">Create Patient Profile</button>
          </form>
        </div>
      )}
    </div>
  );

  function renderAiSection() {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="pill pill-sky" style={{ display: 'block', padding: '10px 14px', borderRadius: 6, fontSize: 12.5 }}>
          All insights below are marked <strong>AI-Generated</strong> from Mindful Intelligence and require doctor review before updating care plans.
        </div>
        {workspace.aiRecommendations.map((rec) => {
          const support = JSON.parse(rec.supporting_data_json || '{}');
          return (
            <div key={rec.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="pill pill-dark">AI-GENERATED</span>
                  <span className="pill pill-amber">{rec.type.replace('_', ' ').toUpperCase()}</span>
                  <strong style={{ fontSize: 15 }}>{rec.title}</strong>
                </div>
                <span className={`pill ${rec.status === 'pending' ? 'pill-red' : 'pill-sage'}`}>{rec.status.toUpperCase()}</span>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: '10px 0' }}>{rec.message}</p>
              <div className="font-mono" style={{ fontSize: 11.5, background: 'var(--bg-alabaster)', padding: 10, borderRadius: 6, marginBottom: 12 }}>
                Supporting telemetry: {JSON.stringify(support)}
              </div>
              {rec.status === 'pending' ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="input"
                    style={{ maxWidth: 320 }}
                    placeholder="Record reason for accept / reject / modify..."
                    value={reviewReasons[rec.id] || ''}
                    onChange={(e) => setReviewReasons({ ...reviewReasons, [rec.id]: e.target.value })}
                  />
                  <button className="btn btn-sage btn-sm" onClick={() => handleReviewRecommendation(rec.id, 'accepted', true)}>
                    Accept & Add to Care Plan
                  </button>
                  <button className="btn btn-dark btn-sm" onClick={() => handleReviewRecommendation(rec.id, 'modified', true)}>
                    Modify & Apply
                  </button>
                  <button className="btn btn-light btn-sm" onClick={() => handleReviewRecommendation(rec.id, 'rejected', false)}>
                    Reject
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Clinician decision recorded: {rec.doctor_reason || rec.status} ({formatDateTime(rec.reviewed_at)})
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderCarePlanSection() {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 20 }}>
        {/* Creator */}
        <form className="card" onSubmit={handlePublishPlan} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Create & Publish Care Plan</h3>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Plan Title</label>
            <input className="input" value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} required />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Plan Duration</label>
            <select className="select" value={planForm.duration_days} onChange={(e) => setPlanForm({ ...planForm, duration_days: Number(e.target.value) })}>
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
              <option value={30}>30 Days</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Select Cognitive Activities</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {GAMES_CATALOG.map((gm) => {
                const selected = planForm.games.find((g) => g.game_key === gm.key);
                return (
                  <div key={gm.key} style={{ border: '1px solid var(--border-hairline)', borderRadius: 6, padding: 10 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                      <input type="checkbox" checked={Boolean(selected)} onChange={() => toggleGameInPlan(gm)} />
                      {gm.title} <span className="pill pill-stone">{gm.domainLabel}</span>
                    </label>
                    {selected && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 8 }}>
                        <select
                          className="select"
                          value={selected.difficulty}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              games: planForm.games.map((g) => (g.game_key === gm.key ? { ...g, difficulty: e.target.value } : g))
                            })
                          }
                        >
                          <option value="gentle">Gentle</option>
                          <option value="moderate">Moderate</option>
                          <option value="challenging">Challenging</option>
                        </select>
                        <input
                          className="input"
                          type="number"
                          min="2"
                          max="30"
                          value={selected.duration_min}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              games: planForm.games.map((g) => (g.game_key === gm.key ? { ...g, duration_min: Number(e.target.value) } : g))
                            })
                          }
                          title="Duration (mins)"
                        />
                        <input
                          className="input"
                          type="number"
                          min="1"
                          max="3"
                          value={selected.daily_frequency}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              games: planForm.games.map((g) => (g.game_key === gm.key ? { ...g, daily_frequency: Number(e.target.value) } : g))
                            })
                          }
                          title="Daily frequency"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Doctor Instructions (breaks, assistance, pacing)</label>
            <textarea className="textarea" rows={3} value={planForm.instructions} onChange={(e) => setPlanForm({ ...planForm, instructions: e.target.value })} />
          </div>
          <button className="btn btn-dark" type="submit">
            <CheckCircle2 size={15} /> Publish Care Plan to Patient Portal
          </button>
        </form>

        {/* Existing Plans & Monitoring */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Care Plan Adherence & Engagement</h3>
            <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
              Completed: <strong>{workspace.engagement.completedSessions}/{workspace.engagement.totalSessions}</strong> ({workspace.engagement.completionRate}%) ·
              Morning Avg: <strong>{workspace.engagement.morningAvgAccuracy ?? '—'}%</strong> ·
              Evening Avg: <strong>{workspace.engagement.eveningAvgAccuracy ?? '—'}%</strong>
            </div>
          </div>
          {workspace.carePlans.map((cp) => (
            <div key={cp.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{cp.title} (v{cp.version})</strong>
                <span className={`pill ${cp.status === 'active' ? 'pill-sage' : cp.status === 'paused' ? 'pill-amber' : 'pill-stone'}`}>
                  {cp.status.toUpperCase()}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', margin: '4px 0 8px' }}>
                {cp.start_date} → {cp.end_date} ({cp.duration_days} days)
              </div>
              <p style={{ fontSize: 13, margin: '0 0 10px' }}>{cp.instructions}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {cp.games.map((g) => (
                  <span key={g.id} className="pill pill-sky">{g.game_title} · {g.difficulty} · {g.duration_min}m</span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {cp.status === 'active' && (
                  <button className="btn btn-light btn-sm" onClick={() => handlePlanLifecycle(cp.id, 'paused')}>Pause Plan</button>
                )}
                {cp.status === 'paused' && (
                  <button className="btn btn-sage btn-sm" onClick={() => handlePlanLifecycle(cp.id, 'active')}>Resume Plan</button>
                )}
                {(cp.status === 'active' || cp.status === 'paused') && (
                  <button className="btn btn-accent btn-sm" onClick={() => handlePlanLifecycle(cp.id, 'ended')}>End Plan</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderNotesAndGarden() {
    const g = workspace.garden;
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
        {/* Doctor Notes */}
        <div className="card">
          <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Doctor Review Notes</h3>
          <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input className="input" placeholder="Add clinical observation note..." value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            <button className="btn btn-dark btn-sm" type="submit">Add</button>
          </form>
          {workspace.doctorNotes.map((n) => (
            <div key={n.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3' }}>
              <div style={{ fontSize: 13 }}>{n.content}</div>
              <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>{n.doctor_name} · {formatDateTime(n.created_at)}</div>
            </div>
          ))}
        </div>

        {/* Caregiver Observation Review */}
        <div className="card">
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Caregiver Observation Review</h3>
          <div style={{ fontSize: 11.5, color: 'var(--accent-amber)', marginBottom: 10 }}>
            {workspace.caregiverAnalysis.sourceType}
          </div>
          {workspace.caregiverAnalysis.observations.map((obs) => (
            <div key={obs.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="pill pill-stone">{obs.category} · {obs.severity}</span>
                <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{formatDateTime(obs.observed_at)}</span>
              </div>
              <p style={{ fontSize: 13, margin: '6px 0' }}>{obs.observation_text}</p>
              {obs.reviewed_by_doctor ? (
                <div style={{ fontSize: 12, color: 'var(--accent-sage)' }}>Reply: {obs.doctor_response}</div>
              ) : (
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input" placeholder="Reply to caregiver..." value={obsReply[obs.id] || ''} onChange={(e) => setObsReply({ ...obsReply, [obs.id]: e.target.value })} />
                  <button className="btn btn-dark btn-sm" onClick={() => handleReviewObservation(obs.id)}>Mark Reviewed</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Virtual Garden Monitoring */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Sprout size={18} color="var(--accent-sage)" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Virtual Garden Engagement Monitor</h3>
          </div>
          {g && (
            <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
              <div>Stage: <strong>{g.stage}</strong></div>
              <div>Active Participation Days: <strong>{g.active_days}</strong></div>
              <div>Water Drops Earned: <strong>{g.water_drops}</strong> · Growth Points: <strong>{g.growth_points}</strong></div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 8 }}>
                Note: Virtual Garden rewards measure participation and motivation rather than clinical outcomes.
              </div>
            </div>
          )}
        </div>

        {/* Pending Memory Lane Approvals */}
        <div className="card">
          <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Family Memory Lane Submissions</h3>
          {workspace.memoryItems.map((m) => (
            <div key={m.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.person_name} ({m.relationship})</div>
                <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{m.place}</div>
              </div>
              {m.status === 'pending' ? (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-sage btn-sm" onClick={() => handleMemoryApproval(m.id, 'approved')}>Approve</button>
                  <button className="btn btn-light btn-sm" onClick={() => handleMemoryApproval(m.id, 'rejected')}>Reject</button>
                </div>
              ) : (
                <span className={`pill ${m.status === 'approved' ? 'pill-sage' : 'pill-red'}`}>{m.status}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderFollowups() {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 18 }}>
        <form className="card" onSubmit={handleScheduleFollowup} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Schedule Follow-up</h3>
          <input className="input" type="datetime-local" value={followupForm.scheduled_for} onChange={(e) => setFollowupForm({ ...followupForm, scheduled_for: e.target.value })} required />
          <input className="input" placeholder="Review Reason" value={followupForm.reason} onChange={(e) => setFollowupForm({ ...followupForm, reason: e.target.value })} required />
          <textarea className="textarea" rows={3} placeholder="Preparation notes..." value={followupForm.notes} onChange={(e) => setFollowupForm({ ...followupForm, notes: e.target.value })} />
          <button className="btn btn-dark" type="submit"><Plus size={14} /> Schedule Review</button>
        </form>

        <div className="card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Upcoming & Previous Reviews</h3>
          {workspace.followups.map((f) => (
            <div key={f.id} style={{ padding: '12px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{f.reason}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{formatDateTime(f.scheduled_for)} · {f.notes}</div>
              </div>
              <span className={`pill ${f.status === 'scheduled' ? 'pill-sky' : f.status === 'requested' ? 'pill-amber' : 'pill-sage'}`}>
                {f.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderCopilot() {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>AI Doctor Copilot — {workspace.patient.full_name}</h3>
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Grounded strictly in authorized Mindful Moments records. Does not invent patient data or make independent clinical decisions.
            </span>
          </div>
          <MessageSquare size={18} color="var(--accent-terracotta)" />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {COPILOT_PROMPTS.map((p) => (
            <button key={p} className="btn btn-light btn-sm" onClick={() => handleCopilotAsk(p)}>
              {p}
            </button>
          ))}
        </div>

        <div style={{ background: 'var(--bg-alabaster)', borderRadius: 8, padding: 16, minHeight: 240, maxHeight: 420, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {copilotMessages.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: 13.5 }}>Select a prompt above or ask a question about {workspace.patient.full_name}.</div>
          ) : (
            copilotMessages.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'doctor' ? 'flex-end' : 'flex-start',
                  maxWidth: '82%',
                  background: m.role === 'doctor' ? 'var(--bg-obsidian)' : '#fff',
                  color: m.role === 'doctor' ? '#fff' : 'var(--ink-primary)',
                  border: m.role === 'doctor' ? 'none' : '1px solid var(--border-hairline)',
                  padding: '12px 14px',
                  borderRadius: 8,
                  whiteSpace: 'pre-line',
                  fontSize: 13.5,
                  lineHeight: 1.5
                }}
              >
                {m.text}
                {m.groundedIn && (
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 8 }}>
                    Grounded in: {m.groundedIn.join(' · ')}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCopilotAsk();
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input
            className="input"
            placeholder="Ask AI Doctor Copilot about this patient..."
            value={copilotInput}
            onChange={(e) => setCopilotInput(e.target.value)}
          />
          <button className="btn btn-dark" type="submit"><Send size={14} /> Ask</button>
        </form>
      </div>
    );
  }
}
