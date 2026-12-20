import React, { useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from './api';
import LandingPortalPage from './components/LandingPortalPage';
import DoctorPortal from './components/DoctorPortal';
import PatientPortal from './components/PatientPortal';
import CaregiverPortal from './components/CaregiverPortal';
import AdminPortal from './components/AdminPortal';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiFetch('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  function handleAuthenticated(token, userObj) {
    setToken(token);
    setUser(userObj);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-stone)' }}>
        <span className="font-display" style={{ fontSize: 28 }}>MINDFUL MOMENTS...</span>
      </div>
    );
  }

  if (!user) {
    return <LandingPortalPage onAuthenticated={handleAuthenticated} />;
  }

  if (user.role === 'doctor') return <DoctorPortal user={user} onLogout={handleLogout} />;
  if (user.role === 'patient') return <PatientPortal user={user} onLogout={handleLogout} />;
  if (user.role === 'caregiver') return <CaregiverPortal user={user} onLogout={handleLogout} />;
  if (user.role === 'admin') return <AdminPortal user={user} onLogout={handleLogout} />;

  return <LandingPortalPage onAuthenticated={handleAuthenticated} />;
}
