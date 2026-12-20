import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  FileKey2,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  Stethoscope,
  UserPlus,
  Users
} from 'lucide-react';
import { apiFetch, ALL_LANGUAGES, formatDateTime } from '../api';

export default function AdminPortal({ user, onLogout }) {
  const [tab, setTab] = useState('dashboard'); // dashboard | doctors | patients | analytics | audit
  const [data, setData] = useState(null);
  const [banner, setBanner] = useState('');

  const [docForm, setDocForm] = useState({ name: '', email: '', department: 'Neurology & Cognitive Care', preferred_language: 'English' });
  const [patForm, setPatForm] = useState({ full_name: '', age: 72, gender: 'Female', preferred_language: 'English', doctor_user_id: '' });
  const [assignForm, setAssignForm] = useState({ patientId: '', doctorId: '', transfer: false });
  const [cgForm, setCgForm] = useState({ patientId: '', caregiverId: '', relationship: 'Family Member', consent_status: 'approved' });

  async function loadOverview() {
    try {
      const res = await apiFetch('/admin/overview');
      setData(res);
      if (res.doctors?.length > 0 && !patForm.doctor_user_id) {
        setPatForm((f) => ({ ...f, doctor_user_id: res.doctors.find((d) => d.status === 'active')?.id || '' }));
      }
    } catch (err) {
      setBanner(err.message);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function handleDoctorStatus(userId, status) {
    try {
      await apiFetch(`/admin/doctors/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      setBanner(`Doctor account updated (${status}).`);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleRegisterDoctor(e) {
    e.preventDefault();
    try {
      await apiFetch('/admin/doctors', { method: 'POST', body: JSON.stringify(docForm) });
      setDocForm({ name: '', email: '', department: 'Neurology & Cognitive Care', preferred_language: 'English' });
      setBanner('Doctor registered and activated.');
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleRegisterPatient(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/admin/patients', { method: 'POST', body: JSON.stringify(patForm) });
      setPatForm({ ...patForm, full_name: '' });
      setBanner(`Patient ${res.patient_code} registered.`);
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleAssignDoctor(e) {
    e.preventDefault();
    try {
      await apiFetch(`/admin/patients/${assignForm.patientId}/assign-doctor`, {
        method: 'POST',
        body: JSON.stringify({ doctor_user_id: assignForm.doctorId, transfer: assignForm.transfer })
      });
      setBanner(assignForm.transfer ? 'Patient transferred to selected doctor.' : 'Doctor assigned to patient.');
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  async function handleCaregiverAccess(e) {
    e.preventDefault();
    try {
      await apiFetch(`/admin/patients/${cgForm.patientId}/caregiver-access`, {
        method: 'POST',
        body: JSON.stringify({
          caregiver_user_id: cgForm.caregiverId,
          relationship: cgForm.relationship,
          consent_status: cgForm.consent_status
        })
      });
      setBanner('Caregiver access & consent record updated.');
      loadOverview();
    } catch (err) {
      setBanner(err.message);
    }
  }

  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <div style={{ padding: '4px 8px 18px', borderBottom: '1px solid var(--border-dark)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 9, height: 9, background: 'var(--accent-sky)' }} />
            <span className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>MINDFUL MOMENTS</span>
          </div>
          <div className="font-mono" style={{ fontSize: 10.5, color: '#9c968b', marginTop: 4 }}>
            HOSPITAL ADMINISTRATOR PORTAL
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 16, flex: 1 }}>
          {[
            { id: 'dashboard', label: 'Hospital Dashboard', icon: LayoutDashboard },
            { id: 'doctors', label: 'Doctor Management', icon: Stethoscope },
            { id: 'patients', label: 'Patient Administration', icon: Users },
            { id: 'analytics', label: 'Hospital Analytics', icon: BarChart3 },
            { id: 'audit', label: 'Security & Audit Logs', icon: ShieldAlert }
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
          <div style={{ fontSize: 11, color: '#9c968b', marginBottom: 10 }}>{user.department}</div>
          <button className="btn btn-light btn-sm" style={{ width: '100%' }} onClick={onLogout}>
            <LogOut size={13} /> Switch / Sign Out
          </button>
        </div>
      </aside>

      <main className="portal-main">
        <div style={{ marginBottom: 20 }}>
          <div className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
            SYSTEM GOVERNANCE · CLINICAL NOTES RESTRICTED TO AUTHORIZED DOCTORS
          </div>
          <h1 className="font-display" style={{ fontSize: 40, margin: 0 }}>
            {tab === 'dashboard' && 'HOSPITAL OPERATIONS OVERVIEW'}
            {tab === 'doctors' && 'DOCTOR ACCOUNTS & DEPARTMENTS'}
            {tab === 'patients' && 'PATIENT ADMINISTRATION & CONSENT'}
            {tab === 'analytics' && 'DE-IDENTIFIED HOSPITAL ANALYTICS'}
            {tab === 'audit' && 'SECURITY, ACCESS & CONSENT AUDIT'}
          </h1>
        </div>

        {banner && (
          <div className="pill pill-sage" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 6, marginBottom: 16 }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
          </div>
        )}

        {data && tab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="kpi-grid">
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>REGISTERED DOCTORS</span>
                <div className="kpi-value">{data.stats.totalDoctors}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>REGISTERED PATIENTS</span>
                <div className="kpi-value">{data.stats.totalPatients}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>ACTIVE CARE PLANS</span>
                <div className="kpi-value" style={{ color: 'var(--accent-sage)' }}>{data.stats.activeCarePlans}</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>PENDING APPROVALS</span>
                <div className="kpi-value" style={{ color: 'var(--accent-amber)' }}>{data.stats.pendingApprovals}</div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Pending Account Approvals</h3>
              {data.doctors.filter((d) => d.status === 'pending').length === 0 ? (
                <p style={{ color: 'var(--ink-muted)', fontSize: 13 }}>No pending doctor approvals.</p>
              ) : (
                data.doctors
                  .filter((d) => d.status === 'pending')
                  .map((d) => (
                    <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #efebe3' }}>
                      <div>
                        <strong>{d.name}</strong> · {d.department} ({d.email})
                      </div>
                      <button className="btn btn-sage btn-sm" onClick={() => handleDoctorStatus(d.id, 'active')}>
                        <Check size={14} /> Approve Doctor
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {data && tab === 'doctors' && (
          <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 18 }}>
            <form className="card" onSubmit={handleRegisterDoctor} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Register Doctor</h3>
              <input className="input" placeholder="Doctor Name" value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} required />
              <input className="input" type="email" placeholder="Hospital Email" value={docForm.email} onChange={(e) => setDocForm({ ...docForm, email: e.target.value })} required />
              <input className="input" placeholder="Department" value={docForm.department} onChange={(e) => setDocForm({ ...docForm, department: e.target.value })} />
              <select className="select" value={docForm.preferred_language} onChange={(e) => setDocForm({ ...docForm, preferred_language: e.target.value })}>
                {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <button className="btn btn-dark" type="submit"><UserPlus size={14} /> Register Doctor</button>
            </form>

            <div className="card">
              <table className="table-clean">
                <thead>
                  <tr>
                    <th>Doctor</th>
                    <th>Department</th>
                    <th>Patients</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.doctors.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{d.email}</div>
                      </td>
                      <td>{d.department}</td>
                      <td>{d.assigned_patients_count}</td>
                      <td>
                        <span className={`pill ${d.status === 'active' ? 'pill-sage' : d.status === 'pending' ? 'pill-amber' : 'pill-red'}`}>
                          {d.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {d.status !== 'active' && (
                            <button className="btn btn-sage btn-sm" onClick={() => handleDoctorStatus(d.id, 'active')}>Activate</button>
                          )}
                          {d.status === 'active' && (
                            <button className="btn btn-light btn-sm" onClick={() => handleDoctorStatus(d.id, 'deactivated')}>Deactivate</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {data && tab === 'patients' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
              <form className="card" onSubmit={handleRegisterPatient} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Register Patient</h3>
                <input className="input" placeholder="Full Name" value={patForm.full_name} onChange={(e) => setPatForm({ ...patForm, full_name: e.target.value })} required />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="input" type="number" placeholder="Age" value={patForm.age} onChange={(e) => setPatForm({ ...patForm, age: e.target.value })} required />
                  <select className="select" value={patForm.preferred_language} onChange={(e) => setPatForm({ ...patForm, preferred_language: e.target.value })}>
                    {ALL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <select className="select" value={patForm.doctor_user_id} onChange={(e) => setPatForm({ ...patForm, doctor_user_id: e.target.value })}>
                  <option value="">Assign Primary Doctor...</option>
                  {data.doctors.filter((d) => d.status === 'active').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <button className="btn btn-dark btn-sm" type="submit">Register Patient</button>
              </form>

              <form className="card" onSubmit={handleAssignDoctor} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Assign / Transfer Doctor</h3>
                <select className="select" value={assignForm.patientId} onChange={(e) => setAssignForm({ ...assignForm, patientId: e.target.value })} required>
                  <option value="">Select Patient...</option>
                  {data.patients.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.patient_code})</option>)}
                </select>
                <select className="select" value={assignForm.doctorId} onChange={(e) => setAssignForm({ ...assignForm, doctorId: e.target.value })} required>
                  <option value="">Select Doctor...</option>
                  {data.doctors.filter((d) => d.status === 'active').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={assignForm.transfer} onChange={(e) => setAssignForm({ ...assignForm, transfer: e.target.checked })} />
                  Transfer exclusive primary care (replace previous)
                </label>
                <button className="btn btn-dark btn-sm" type="submit">Update Assignment</button>
              </form>

              <form className="card" onSubmit={handleCaregiverAccess} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Manage Caregiver Access & Consent</h3>
                <select className="select" value={cgForm.patientId} onChange={(e) => setCgForm({ ...cgForm, patientId: e.target.value })} required>
                  <option value="">Select Patient...</option>
                  {data.patients.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.patient_code})</option>)}
                </select>
                <select className="select" value={cgForm.caregiverId} onChange={(e) => setCgForm({ ...cgForm, caregiverId: e.target.value })} required>
                  <option value="">Select Caregiver...</option>
                  {data.caregivers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.email})</option>)}
                </select>
                <select className="select" value={cgForm.consent_status} onChange={(e) => setCgForm({ ...cgForm, consent_status: e.target.value })}>
                  <option value="approved">Approved (Consent Granted)</option>
                  <option value="pending">Pending</option>
                  <option value="revoked">Revoked</option>
                </select>
                <button className="btn btn-dark btn-sm" type="submit">Save Caregiver Consent</button>
              </form>
            </div>

            <div className="card">
              <table className="table-clean">
                <thead>
                  <tr>
                    <th>Patient ID</th>
                    <th>Name</th>
                    <th>Language</th>
                    <th>Assigned Doctors</th>
                    <th>Linked Caregivers</th>
                  </tr>
                </thead>
                <tbody>
                  {data.patients.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono">{p.patient_code}</td>
                      <td style={{ fontWeight: 600 }}>{p.full_name} (Age {p.age})</td>
                      <td>{p.preferred_language}</td>
                      <td>{p.assignedDoctors.map((d) => d.name).join(', ') || 'Unassigned'}</td>
                      <td>{p.assignedCaregivers.map((c) => `${c.name} (${c.consent_status})`).join(', ') || 'None'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {data && tab === 'analytics' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="pill pill-sky" style={{ display: 'block', padding: '10px 14px', borderRadius: 6 }}>
              Aggregated, de-identified hospital engagement statistics. Individual clinical notes remain restricted to authorized treating doctors.
            </div>
            <div className="kpi-grid">
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>SESSION PARTICIPATION</span>
                <div className="kpi-value">{data.stats.participationRate}%</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>CARE PLAN COMPLETION</span>
                <div className="kpi-value">{data.stats.carePlanCompletionRate}%</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>FOLLOW-UP COMPLETION</span>
                <div className="kpi-value">{data.stats.followupCompletionRate}%</div>
              </div>
              <div className="card">
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>TOTAL SESSIONS LOGGED</span>
                <div className="kpi-value">{data.stats.totalSessions}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Cognitive Game Usage</h3>
                {data.analytics.gameUsage.map((g) => (
                  <div key={g.game_key} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #efebe3' }}>
                    <span>{g.game_key.replace(/_/g, ' ')}</span>
                    <strong>{g.completed_count}/{g.sessions_count} completed</strong>
                  </div>
                ))}
              </div>
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Regional Language Distribution</h3>
                {data.analytics.languageUsage.map((l) => (
                  <div key={l.language} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #efebe3' }}>
                    <span>{l.language}</span>
                    <strong>{l.patient_count} patient(s)</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {data && tab === 'audit' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 18 }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <FileKey2 size={18} color="var(--accent-sky)" />
                <h3 style={{ margin: 0, fontSize: 16 }}>Patient Consent Records</h3>
              </div>
              <table className="table-clean">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Subject</th>
                    <th>Consent Type</th>
                    <th>Status</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.consentRecords.map((c) => (
                    <tr key={c.id}>
                      <td>{c.patient_name} ({c.patient_code})</td>
                      <td>{c.subject_name || '—'}</td>
                      <td>{c.consent_type}</td>
                      <td><span className={`pill ${c.status === 'granted' ? 'pill-sage' : 'pill-red'}`}>{c.status}</span></td>
                      <td>{formatDateTime(c.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Security & Activity Audit Log</h3>
              <table className="table-clean">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Role</th>
                    <th>Action</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="font-mono" style={{ fontSize: 11.5 }}>{formatDateTime(a.created_at)}</td>
                      <td>{a.actor_name || 'System'}</td>
                      <td><span className="pill pill-stone">{a.actor_role}</span></td>
                      <td className="font-mono" style={{ fontSize: 12 }}>{a.action}</td>
                      <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{a.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
