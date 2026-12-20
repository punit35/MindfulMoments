import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  HeartHandshake,
  Images,
  LayoutDashboard,
  LogOut,
  MessageSquarePlus,
  Sparkles
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../api';

export default function CaregiverPortal({ user, onLogout }) {
  const [tab, setTab] = useState('dashboard'); // dashboard | observations | memories | reminders | doctor
  const [data, setData] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [banner, setBanner] = useState('');

  const [obsForm, setObsForm] = useState({ category: 'mood', severity: 'mild', observation_text: '' });
  const [memForm, setMemForm] = useState({
    person_name: '',
    relationship: '',
    place: '',
    story_text: '',
    photo_url: '',
    voice_note_text: '',
    event_date: ''
  });
  const [followupForm, setFollowupForm] = useState({ preferred_date: '', reason: '' });

  async function loadDashboard(pid = selectedPatientId) {
    try {
      const qs = pid ? `?patientId=${pid}` : '';
      const res = await apiFetch(`/caregiver/dashboard${qs}`);
      setData(res);
      if (!selectedPatientId && res.linkedPatients?.length > 0) {
        setSelectedPatientId(res.linkedPatients[0].id);
      }
    } catch (err) {
      setBanner(err.message);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleSubmitObservation(e) {
    e.preventDefault();
    try {
      await apiFetch(`/caregiver/patients/${selectedPatientId}/observations`, {
        method: 'POST',
        body: JSON.stringify(obsForm)
      });
      setObsForm({ category: 'mood', severity: 'mild', observation_text: '' });
      setBanner('Observation shared with authorized doctor.');
      loadDashboard(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleSubmitMemory(e) {
    e.preventDefault();
    try {
      await apiFetch(`/caregiver/patients/${selectedPatientId}/memories`, {
        method: 'POST',
        body: JSON.stringify(memForm)
      });
      setMemForm({ person_name: '', relationship: '', place: '', story_text: '', photo_url: '', voice_note_text: '', event_date: '' });
      setBanner('Family memory submitted for patient/doctor approval.');
      loadDashboard(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  function handlePhotoFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setMemForm((prev) => ({ ...prev, photo_url: String(reader.result || '') }));
    reader.readAsDataURL(file);
  }

  async function handleFollowupRequest(e) {
    e.preventDefault();
    try {
      await apiFetch(`/caregiver/patients/${selectedPatientId}/followup-request`, {
        method: 'POST',
        body: JSON.stringify(followupForm)
      });
      setFollowupForm({ preferred_date: '', reason: '' });
      setBanner('Follow-up request sent to doctor.');
      loadDashboard(selectedPatientId);
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function markRead(id) {
    await apiFetch(`/caregiver/notifications/${id}/read`, { method: 'PATCH' });
    loadDashboard(selectedPatientId);
  }

  const spd = data?.selectedPatientData;
  const unreadCount = (data?.notifications || []).filter((n) => !n.is_read).length;

  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <div style={{ padding: '4px 8px 18px', borderBottom: '1px solid var(--border-dark)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 9, height: 9, background: 'var(--accent-amber)' }} />
            <span className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>MINDFUL MOMENTS</span>
          </div>
          <div className="font-mono" style={{ fontSize: 10.5, color: '#9c968b', marginTop: 4 }}>
            CAREGIVER PORTAL · FAMILY SUPPORT
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 16, flex: 1 }}>
          {[
            { id: 'dashboard', label: 'Caregiver Dashboard', icon: LayoutDashboard },
            { id: 'observations', label: 'Observations & AI', icon: Sparkles },
            { id: 'memories', label: 'Family Memory Lane', icon: Images },
            { id: 'reminders', label: `Reminders (${unreadCount})`, icon: Bell },
            { id: 'doctor', label: 'Doctor Communication', icon: CalendarPlus }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} className={`sidebar-nav-btn ${tab === item.id ? 'active' : ''}`} onClick={() => setTab(item.id)}>
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid var(--border-dark)', paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{user.name}</div>
          <div style={{ fontSize: 11, color: '#9c968b', marginBottom: 10 }}>Consent-Verified Caregiver</div>
          <button className="btn btn-light btn-sm" style={{ width: '100%' }} onClick={onLogout}>
            <LogOut size={13} /> Switch / Sign Out
          </button>
        </div>
      </aside>

      <main className="portal-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              CONSENT-VERIFIED FAMILY ACCESS · CARE PLANS ARE DOCTOR-PRESCRIBED
            </div>
            <h1 className="font-display" style={{ fontSize: 40, margin: 0 }}>
              {spd ? `${spd.patient.full_name} (${spd.patient.patient_code})` : 'CAREGIVER PORTAL'}
            </h1>
          </div>

          {data?.linkedPatients?.length > 1 && (
            <select
              className="select"
              style={{ width: 240 }}
              value={selectedPatientId || ''}
              onChange={(e) => {
                const pid = Number(e.target.value);
                setSelectedPatientId(pid);
                loadDashboard(pid);
              }}
            >
              {data.linkedPatients.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name} ({p.relationship})</option>
              ))}
            </select>
          )}
        </div>

        {banner && (
          <div className="pill pill-sage" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 6, marginBottom: 16 }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
          </div>
        )}

        {!spd && data ? (
          <div className="card">
            <HeartHandshake size={24} color="var(--accent-amber)" />
            <h3 style={{ margin: '10px 0 6px' }}>No Consent-Approved Patient Linked Yet</h3>
            <p style={{ color: 'var(--ink-secondary)', margin: 0 }}>
              Please ask the patient or hospital administrator to approve caregiver access before viewing care details.
            </p>
          </div>
        ) : null}

        {spd && tab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="kpi-grid">
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>RELATIONSHIP</span>
                <div style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>{spd.patient.relationship}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>TODAY'S ACTIVITIES</span>
                <div className="kpi-value">
                  {spd.assignedGames.filter((g) => g.completedToday).length}/{spd.assignedGames.length}
                </div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>TOTAL COMPLETED</span>
                <div className="kpi-value" style={{ color: 'var(--accent-sage)' }}>{spd.participationStats.completed_sessions || 0}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>SKIPPED SESSIONS</span>
                <div className="kpi-value" style={{ color: 'var(--accent-amber)' }}>{spd.participationStats.skipped_sessions || 0}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              <div className="card">
                <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Doctor-Approved Care Plan Instructions</h3>
                {spd.activePlan ? (
                  <>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>{spd.activePlan.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>Prescribed by {spd.activePlan.doctor_name}</div>
                    <p style={{ fontSize: 13.5, background: 'var(--bg-alabaster)', padding: 12, borderRadius: 6 }}>{spd.activePlan.instructions}</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                      {spd.assignedGames.map((g) => (
                        <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                          <span>{g.game_title} ({g.duration_min}m)</span>
                          <span className={`pill ${g.completedToday ? 'pill-sage' : 'pill-amber'}`}>
                            {g.completedToday ? 'Done Today' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p style={{ color: 'var(--ink-muted)' }}>No active care plan.</p>
                )}
              </div>

              <div className="card">
                <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Upcoming Reminders & Appointments</h3>
                {spd.reminders.map((r) => (
                  <div key={r.id} style={{ padding: '6px 0', borderBottom: '1px solid #efebe3', fontSize: 13 }}>
                    <strong>{r.time_label}</strong> — {r.title}
                  </div>
                ))}
                <h4 style={{ margin: '14px 0 8px', fontSize: 14 }}>Doctor Appointments</h4>
                {spd.appointments.map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}>
                    <span>{a.reason}</span>
                    <span className="pill pill-sky">{formatDateTime(a.scheduled_for)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {spd && tab === 'observations' && (
          <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 18 }}>
            <form className="card" onSubmit={handleSubmitObservation} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Record Daily Observation</h3>
              <select className="select" value={obsForm.category} onChange={(e) => setObsForm({ ...obsForm, category: e.target.value })}>
                <option value="mood">Mood Changes</option>
                <option value="sleep">Sleep Patterns</option>
                <option value="appetite">Appetite Observations</option>
                <option value="confusion">Confusion or Frustration</option>
                <option value="routine">Daily Routine Changes</option>
                <option value="wellbeing">General Wellbeing</option>
              </select>
              <select className="select" value={obsForm.severity} onChange={(e) => setObsForm({ ...obsForm, severity: e.target.value })}>
                <option value="positive">Positive Moment</option>
                <option value="mild">Mild Observation</option>
                <option value="notable">Notable Change</option>
              </select>
              <textarea
                className="textarea"
                rows={4}
                placeholder="Describe what you observed (time of day, mood, energy)..."
                value={obsForm.observation_text}
                onChange={(e) => setObsForm({ ...obsForm, observation_text: e.target.value })}
                required
              />
              <button className="btn btn-dark" type="submit">
                <MessageSquarePlus size={15} /> Share with Doctor
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card">
                <div className="pill pill-amber" style={{ marginBottom: 8 }}>AI CAREGIVER OBSERVATION ANALYSIS</div>
                <p style={{ fontSize: 12, color: 'var(--ink-muted)', margin: '0 0 10px' }}>
                  {spd.observationAnalysis.sourceType}
                </p>
                {spd.observationAnalysis.summaryHighlights.map((h, i) => (
                  <div key={i} style={{ padding: '8px 12px', background: 'var(--bg-alabaster)', borderRadius: 6, marginBottom: 6, fontSize: 13.5 }}>
                    {h}
                  </div>
                ))}
              </div>

              <div className="card">
                <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Observation History</h3>
                {spd.observationAnalysis.observations.map((o) => (
                  <div key={o.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="pill pill-stone">{o.category} · {o.severity}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{formatDateTime(o.observed_at)}</span>
                    </div>
                    <p style={{ margin: '6px 0', fontSize: 13.5 }}>{o.observation_text}</p>
                    {o.reviewed_by_doctor ? (
                      <div style={{ fontSize: 12.5, color: 'var(--accent-sage)' }}>Doctor reply: {o.doctor_response}</div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Awaiting doctor review</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {spd && tab === 'memories' && (
          <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 18 }}>
            <form className="card" onSubmit={handleSubmitMemory} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Contribute Family Memory</h3>
              <input className="input" placeholder="Person Name (e.g., Aarav)" value={memForm.person_name} onChange={(e) => setMemForm({ ...memForm, person_name: e.target.value })} required />
              <input className="input" placeholder="Relationship (e.g., Grandson)" value={memForm.relationship} onChange={(e) => setMemForm({ ...memForm, relationship: e.target.value })} />
              <input className="input" placeholder="Important Place" value={memForm.place} onChange={(e) => setMemForm({ ...memForm, place: e.target.value })} />
              <input className="input" type="date" value={memForm.event_date} onChange={(e) => setMemForm({ ...memForm, event_date: e.target.value })} />
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Upload Photograph (or paste URL)</label>
                <input type="file" accept="image/*" onChange={handlePhotoFile} style={{ fontSize: 12, marginTop: 4 }} />
                <input className="input" style={{ marginTop: 6 }} placeholder="Or image URL..." value={memForm.photo_url} onChange={(e) => setMemForm({ ...memForm, photo_url: e.target.value })} />
              </div>
              <textarea className="textarea" rows={3} placeholder="Personal memory story..." value={memForm.story_text} onChange={(e) => setMemForm({ ...memForm, story_text: e.target.value })} required />
              <input className="input" placeholder="Warm voice message text (read aloud to patient)" value={memForm.voice_note_text} onChange={(e) => setMemForm({ ...memForm, voice_note_text: e.target.value })} />
              <button className="btn btn-dark" type="submit">Submit to Memory Lane</button>
            </form>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Contributed Memories</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                {spd.memories.map((m) => (
                  <div key={m.id} style={{ border: '1px solid var(--border-hairline)', borderRadius: 8, overflow: 'hidden' }}>
                    {m.photo_url && <img src={m.photo_url} alt={m.person_name} style={{ width: '100%', height: 130, objectFit: 'cover' }} />}
                    <div style={{ padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{m.person_name}</strong>
                        <span className={`pill ${m.status === 'approved' ? 'pill-sage' : m.status === 'pending' ? 'pill-amber' : 'pill-red'}`}>
                          {m.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{m.relationship} · {m.place}</div>
                      <p style={{ fontSize: 12.5, margin: '6px 0 0' }}>{m.story_text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {spd && tab === 'reminders' && (
          <div className="card">
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Authorized Notifications & Reminders</h3>
            {(data?.notifications || []).map((n) => (
              <div key={n.id} style={{ padding: '12px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: n.is_read ? 500 : 700 }}>{n.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{n.message}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{formatDateTime(n.created_at)}</div>
                </div>
                {!n.is_read && <button className="btn btn-light btn-sm" onClick={() => markRead(n.id)}>Mark Read</button>}
              </div>
            ))}
          </div>
        )}

        {spd && tab === 'doctor' && (
          <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 18 }}>
            <form className="card" onSubmit={handleFollowupRequest} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Request Doctor Follow-up</h3>
              <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', margin: 0 }}>
                Caregivers can request a clinical review and share updates, while prescribed care plans remain doctor-controlled.
              </p>
              <input className="input" type="datetime-local" value={followupForm.preferred_date} onChange={(e) => setFollowupForm({ ...followupForm, preferred_date: e.target.value })} />
              <textarea className="textarea" rows={3} placeholder="Reason for follow-up request..." value={followupForm.reason} onChange={(e) => setFollowupForm({ ...followupForm, reason: e.target.value })} required />
              <button className="btn btn-dark" type="submit">Send Follow-up Request</button>
            </form>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Scheduled & Requested Follow-ups</h3>
              {spd.appointments.map((a) => (
                <div key={a.id} style={{ padding: '10px 0', borderBottom: '1px solid #efebe3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{a.reason}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{a.doctor_name} · {formatDateTime(a.scheduled_for)}</div>
                  </div>
                  <span className={`pill ${a.status === 'scheduled' ? 'pill-sky' : a.status === 'requested' ? 'pill-amber' : 'pill-sage'}`}>
                    {a.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
