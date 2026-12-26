import React, { useState } from 'react';
import { Flame, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TEAM_NAME } from '../firebase';
import { KABADDI_POSITIONS } from '../utils/metrics';

export default function AuthPage() {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, authError } = useAuth();
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [position, setPosition] = useState('All-Rounder');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email.trim(), password);
      } else {
        if (!displayName.trim()) {
          throw new Error('Please enter your full name.');
        }
        await registerWithEmail({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          position,
          jerseyNumber,
          heightCm,
          weightKg,
        });
      }
    } catch (err) {
      setError(err?.message?.replace('Firebase: ', '') || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError('');
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err?.message?.replace('Firebase: ', '') || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand" style={{ padding: 0, marginBottom: 18 }}>
          <div className="brand-mark">
            <Flame size={22} />
          </div>
          <div>
            <div className="brand-title">{TEAM_NAME}</div>
            <div className="brand-sub">QR Attendance · Gym · BMI & AI Coach</div>
          </div>
        </div>

        <div className="tabs" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`tab${mode === 'login' ? ' active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            <LogIn size={15} /> Sign In
          </button>
          <button
            type="button"
            className={`tab${mode === 'register' ? ' active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            <UserPlus size={15} /> Join Team
          </button>
        </div>

        {(error || authError) && (
          <div className="alert alert-error" style={{ marginBottom: 14 }}>
            {error || authError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          {mode === 'register' && (
            <>
              <div className="field">
                <label>Full Name</label>
                <input
                  className="input"
                  required
                  placeholder="e.g. Arjun Deshwal"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              <div className="form-grid cols-2">
                <div className="field">
                  <label>Position</label>
                  <select className="select" value={position} onChange={(e) => setPosition(e.target.value)}>
                    {KABADDI_POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Jersey # (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. 7"
                    value={jerseyNumber}
                    onChange={(e) => setJerseyNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid cols-2">
                <div className="field">
                  <label>Height (cm)</label>
                  <input
                    className="input"
                    type="number"
                    min="120"
                    max="230"
                    placeholder="176"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Weight (kg)</label>
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    min="35"
                    max="150"
                    placeholder="74"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label>Email</label>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="player@team.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              className="input"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Player Account'}
          </button>
        </form>

        <div className="divider">or continue with</div>

        <button type="button" className="btn btn-secondary btn-full" onClick={handleGoogle} disabled={busy}>
          Sign in with Google
        </button>

        <p style={{ margin: '14px 0 0', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          The very first account registered on a new Firebase project is automatically assigned Team Admin.
        </p>
      </div>
    </div>
  );
}
