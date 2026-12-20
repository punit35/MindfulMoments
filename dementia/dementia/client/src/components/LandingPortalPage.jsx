import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Brain,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  Lock
} from 'lucide-react';
import { apiFetch, ALL_LANGUAGES } from '../api';

const PORTAL_CARDS = [
  {
    role: 'doctor',
    code: '01 / CLINICAL CONTROL',
    title: 'Doctor Portal',
    subtitle: 'Primary management, AI patient analysis, Doctor Copilot, care-plan creator & cognitive analytics.',
    accent: '#c84b31',
    icon: Stethoscope
  },
  {
    role: 'patient',
    code: '02 / DIGNIFIED CARE',
    title: 'Patient Portal',
    subtitle: 'Simple daily activities, 6 cognitive games, Memory Lane, Virtual Garden & 12-language voice companion.',
    accent: '#2d6a4f',
    icon: HeartHandshake
  },
  {
    role: 'caregiver',
    code: '03 / FAMILY SUPPORT',
    title: 'Caregiver Portal',
    subtitle: 'Consent-verified observation logs, AI observation themes, family memories & doctor communication.',
    accent: '#b86e20',
    icon: UserCheck
  },
  {
    role: 'admin',
    code: '04 / HOSPITAL OVERSIGHT',
    title: 'Hospital Admin',
    subtitle: 'Doctor approvals, patient assignments, de-identified hospital analytics, audit logs & consent records.',
    accent: '#25587a',
    icon: ShieldCheck
  }
];

export default function LandingPortalPage({ onAuthenticated }) {
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [clock, setClock] = useState(new Date());
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [email, setEmail] = useState('dr.ananya@mindful.care');
  const [password, setPassword] = useState('Password123!');
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    password: 'Password123!',
    role: 'caregiver',
    department: 'Memory & Cognitive Care',
    preferred_language: 'English'
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch('/auth/demo-accounts')
      .then((res) => setDemoAccounts(res.accounts || []))
      .catch(() => {});
    const timer = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  async function handleDemoEnter(userId) {
    setBusy(true);
    setErrorMsg('');
    try {
      const data = await apiFetch('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ userId })
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify(regForm)
      });
      if (data.pendingApproval) {
        setStatusMsg(data.message);
      } else {
        onAuthenticated(data.token, data.user);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  const timeString = clock.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-stone)' }}>
      {/* Editorial Top Bar inspired by reference aesthetic */}
      <header className="landing-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 10, height: 10, background: 'var(--accent-terracotta)', display: 'inline-block' }} />
          <span className="font-display" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.04em' }}>
            MINDFUL MOMENTS
          </span>
        </div>

        <nav style={{ display: 'flex', gap: 24, fontSize: 12.5, fontWeight: 600, letterSpacing: '0.04em' }}>
          <a href="#portals" style={{ color: 'var(--ink-primary)', textDecoration: 'none' }}>+ PORTALS</a>
          <a href="#intelligence" style={{ color: 'var(--ink-primary)', textDecoration: 'none' }}>+ MINDFUL AI</a>
          <a href="#workflow" style={{ color: 'var(--ink-primary)', textDecoration: 'none' }}>+ CARE LOOP</a>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <span className="font-mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
            {timeString} IST
          </span>
          <button className="btn btn-dark btn-sm" onClick={() => setShowAuthModal(true)}>
            <Lock size={13} /> SIGN IN
          </button>
        </div>
      </header>

      {/* Bold Editorial Display Hero */}
      <section className="hero-editorial">
        <div style={{ maxWidth: 1360, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap' }}>
            <h1 className="hero-headline">
              A CARE PLATFORM<br />
              SHAPED BY MEMORY
              <span style={{ color: 'var(--accent-terracotta)' }}>.</span>
            </h1>
            <div style={{ maxWidth: 360, paddingBottom: 8 }}>
              <p style={{ fontSize: 14.5, lineHeight: 1.55, color: 'var(--ink-secondary)', margin: '0 0 16px' }}>
                Four connected portals uniting doctors, patients, family caregivers, and hospital administrators around Mindful Intelligence — tracking real cognitive activity without diagnosing or overwhelming.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-dark"
                  onClick={() => {
                    const firstDoc = demoAccounts.find((a) => a.role === 'doctor');
                    if (firstDoc) handleDemoEnter(firstDoc.id);
                    else setShowAuthModal(true);
                  }}
                >
                  ENTER DOCTOR PORTAL <ArrowRight size={15} />
                </button>
                <button className="btn btn-light" onClick={() => setShowAuthModal(true)}>
                  ACCOUNT SIGN IN
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Editorial Contrast Band with Portal Cards */}
      <section className="hero-dark-band" id="portals">
        <div style={{ maxWidth: 1360, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div className="font-mono" style={{ fontSize: 11.5, letterSpacing: '0.1em', color: '#d7a169', marginBottom: 6 }}>
                CONNECTED MULTI-PORTAL ARCHITECTURE
              </div>
              <h2 className="font-display" style={{ fontSize: 'clamp(34px, 4.5vw, 56px)', margin: 0, lineHeight: 0.95 }}>
                SELECT A PORTAL TO EXPLORE LIVE DATA
              </h2>
            </div>
            <div className="font-mono" style={{ fontSize: 12, color: '#cbc4b8' }}>
              SQLITE PERSISTENCE · ROLE-VERIFIED ROUTES · DEMO PASSWORD: Password123!
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
            {PORTAL_CARDS.map((portal) => {
              const Icon = portal.icon;
              const matchingUsers = demoAccounts.filter((u) => u.role === portal.role);
              return (
                <div
                  key={portal.role}
                  style={{
                    background: 'rgba(18, 19, 22, 0.86)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 10,
                    padding: 22,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    backdropFilter: 'blur(8px)'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                      <span className="font-mono" style={{ fontSize: 11, color: '#bfb8aa' }}>{portal.code}</span>
                      <span style={{ width: 34, height: 34, borderRadius: 6, background: portal.accent, display: 'grid', placeItems: 'center', color: '#fff' }}>
                        <Icon size={18} />
                      </span>
                    </div>
                    <h3 className="font-display" style={{ fontSize: 30, margin: '0 0 8px', color: '#fff' }}>{portal.title}</h3>
                    <p style={{ fontSize: 13.5, lineHeight: 1.5, color: '#c8c2b7', margin: '0 0 18px' }}>{portal.subtitle}</p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {matchingUsers.map((u) => (
                      <button
                        key={u.id}
                        disabled={busy}
                        onClick={() => handleDemoEnter(u.id)}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          background: 'rgba(255,255,255,0.07)',
                          border: '1px solid rgba(255,255,255,0.16)',
                          borderRadius: 6,
                          color: '#fff',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 13,
                          fontWeight: 600
                        }}
                      >
                        <span style={{ textAlign: 'left' }}>
                          {u.name}
                          <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: '#b7b0a2' }}>
                            {u.preferred_language} · {u.department}
                          </span>
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Mindful Intelligence & 4-Portal Workflow */}
      <section id="intelligence" style={{ padding: '44px 32px', maxWidth: 1360, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Brain size={20} color="var(--accent-terracotta)" />
              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>CENTRAL AI LAYER</span>
            </div>
            <h3 className="font-display" style={{ fontSize: 30, margin: '0 0 8px' }}>MINDFUL INTELLIGENCE</h3>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', lineHeight: 1.55, margin: 0 }}>
              Seven coordinated modules — Cognitive Analysis, Predictive Difficulty Detection, AI Doctor Copilot, Memory Intelligence, Conversational Assistant, Engagement Intelligence, and Caregiver Observation Analyzer. Always transparent, doctor-reviewed, and non-diagnostic.
            </p>
          </div>

          <div className="card" id="workflow">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Activity size={20} color="var(--accent-sage)" />
              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>CONTINUOUS CARE LOOP</span>
            </div>
            <h3 className="font-display" style={{ fontSize: 30, margin: '0 0 8px' }}>REAL TELEMETRY → CARE PLANS</h3>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', lineHeight: 1.55, margin: 0 }}>
              Every cognitive game completed in the Patient Portal stores accuracy, response speed, hints, mistakes, and fatigue feedback in SQLite — immediately updating Doctor Analytics, Predictive Alerts, Virtual Garden rewards, and Caregiver updates.
            </p>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Sparkles size={20} color="var(--accent-amber)" />
              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>ACCESSIBILITY & CONSENT</span>
            </div>
            <h3 className="font-display" style={{ fontSize: 30, margin: '0 0 8px' }}>12 LANGUAGES & GUARDRAILS</h3>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', lineHeight: 1.55, margin: 0 }}>
              Supports English plus 11 regional Indian languages with speech synthesis, high-contrast/large-text modes, strict doctor-patient and caregiver-consent authorization, and hospital audit logging.
            </p>
          </div>
        </div>
      </section>

      {/* Sign In / Register Modal */}
      {showAuthModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(12,13,15,0.68)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 60,
            padding: 16
          }}
        >
          <div className="card" style={{ maxWidth: 460, width: '100%', padding: 28 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 className="font-display" style={{ fontSize: 30, margin: 0 }}>
                {authMode === 'login' ? 'PORTAL SIGN IN' : 'CREATE ACCOUNT'}
              </h3>
              <button className="btn btn-light btn-sm" onClick={() => setShowAuthModal(false)}>Close</button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
              <button
                className={`btn btn-sm ${authMode === 'login' ? 'btn-dark' : 'btn-light'}`}
                onClick={() => { setAuthMode('login'); setErrorMsg(''); setStatusMsg(''); }}
              >
                Sign In
              </button>
              <button
                className={`btn btn-sm ${authMode === 'register' ? 'btn-dark' : 'btn-light'}`}
                onClick={() => { setAuthMode('register'); setErrorMsg(''); setStatusMsg(''); }}
              >
                Register
              </button>
            </div>

            {errorMsg && <div className="pill pill-red" style={{ display: 'block', padding: '10px 12px', borderRadius: 6, marginBottom: 12 }}>{errorMsg}</div>}
            {statusMsg && <div className="pill pill-sage" style={{ display: 'block', padding: '10px 12px', borderRadius: 6, marginBottom: 12 }}>{statusMsg}</div>}

            {authMode === 'login' ? (
              <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Email</label>
                  <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Password</label>
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <p style={{ fontSize: 12, color: 'var(--ink-muted)', margin: '2px 0' }}>
                  Seeded demo accounts all use password <code>Password123!</code> (e.g., <code>dr.ananya@mindful.care</code>, <code>patient.lakshmi@mindful.care</code>, <code>priya.caregiver@mindful.care</code>, <code>admin@mindful.care</code>).
                </p>
                <button className="btn btn-dark" type="submit" disabled={busy}>
                  {busy ? 'Signing in...' : 'Sign In to Portal'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Full Name</label>
                  <input className="input" value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} required />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Email</label>
                  <input className="input" type="email" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} required />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Password</label>
                  <input className="input" type="password" value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} required />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Role</label>
                    <select className="select" value={regForm.role} onChange={(e) => setRegForm({ ...regForm, role: e.target.value })}>
                      <option value="patient">Patient</option>
                      <option value="caregiver">Caregiver</option>
                      <option value="doctor">Doctor (Admin Approval)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Language</label>
                    <select className="select" value={regForm.preferred_language} onChange={(e) => setRegForm({ ...regForm, preferred_language: e.target.value })}>
                      {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </div>
                </div>
                <button className="btn btn-dark" type="submit" disabled={busy}>
                  {busy ? 'Submitting...' : 'Create Account'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
