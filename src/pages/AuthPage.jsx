import React, { useState } from 'react';
import { Flame, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TEAM_NAME } from '../firebase';
import {
  BLOOD_GROUP_OPTIONS,
  calculateBmi,
  DOMINANT_SIDES,
  EXPERIENCE_LEVELS,
  GENDER_OPTIONS,
  getBmiInfo,
  KABADDI_POSITIONS,
} from '../utils/metrics';

function computeAgeFromDob(dobStr) {
  if (!dobStr) return '';
  const dob = new Date(`${dobStr}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age > 0 && age < 90 ? String(age) : '';
}

export default function AuthPage() {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, sendPasswordReset, authError } = useAuth();
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Player registration details
  const [displayName, setDisplayName] = useState('');
  const [position, setPosition] = useState('All-Rounder');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [facultyBatch, setFacultyBatch] = useState('');
  const [gender, setGender] = useState('Male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('Intermediate');
  const [dominantSide, setDominantSide] = useState('Right');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');

  const previewBmi = calculateBmi(weightKg, heightCm);
  const previewBmiInfo = getBmiInfo(previewBmi);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email.trim(), password);
      } else {
        if (!displayName.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await registerWithEmail({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          position,
          jerseyNumber: jerseyNumber.trim(),
          phone: phone.trim(),
          registrationNo: registrationNo.trim(),
          facultyBatch: facultyBatch.trim(),
          gender,
          dateOfBirth,
          age: age || computeAgeFromDob(dateOfBirth),
          bloodGroup,
          emergencyContact: emergencyContact.trim(),
          experienceLevel,
          dominantSide,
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
    setInfo('');
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err?.message?.replace('Firebase: ', '') || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Enter your email address above first, then click Forgot Password.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setInfo(`Password reset link sent to ${email.trim()}. Check your inbox/spam folder.`);
    } catch (err) {
      setError(err?.message?.replace('Firebase: ', '') || 'Could not send reset email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ maxWidth: mode === 'register' ? 580 : 440 }}>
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
              setInfo('');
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
              setInfo('');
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
        {info && (
          <div className="alert alert-success" style={{ marginBottom: 14 }}>
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          {mode === 'register' && (
            <>
              <div className="form-grid cols-2">
                <div className="field">
                  <label>Full Name *</label>
                  <input
                    className="input"
                    required
                    placeholder="e.g. Arjun Deshwal"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp Number</label>
                  <input
                    className="input"
                    placeholder="e.g. 94771234567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid cols-2">
                <div className="field">
                  <label>Student / Registration No. (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. E/21/123"
                    value={registrationNo}
                    onChange={(e) => setRegistrationNo(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Faculty / Batch / Squad (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. E'Fac · E21"
                    value={facultyBatch}
                    onChange={(e) => setFacultyBatch(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid cols-3">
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
                  <label>Jersey #</label>
                  <input
                    className="input"
                    placeholder="e.g. 7"
                    value={jerseyNumber}
                    onChange={(e) => setJerseyNumber(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Gender</label>
                  <select className="select" value={gender} onChange={(e) => setGender(e.target.value)}>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid cols-3">
                <div className="field">
                  <label>Date of Birth</label>
                  <input
                    className="input"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => {
                      setDateOfBirth(e.target.value);
                      const derived = computeAgeFromDob(e.target.value);
                      if (derived) setAge(derived);
                    }}
                  />
                </div>
                <div className="field">
                  <label>Blood Group</label>
                  <select className="select" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
                    {BLOOD_GROUP_OPTIONS.map((b) => (
                      <option key={b || 'none'} value={b}>
                        {b || 'Select...'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Experience</label>
                  <select
                    className="select"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                  >
                    {EXPERIENCE_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid cols-3">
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
                <div className="field">
                  <label>Dominant Side</label>
                  <select className="select" value={dominantSide} onChange={(e) => setDominantSide(e.target.value)}>
                    {DOMINANT_SIDES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {previewBmi != null && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Live BMI Preview:</span>
                  <strong>{previewBmi}</strong>
                  <span className={`badge badge-${previewBmiInfo.tone}`}>{previewBmiInfo.label}</span>
                </div>
              )}

              <div className="field">
                <label>Emergency Contact (Name &amp; Phone — optional)</label>
                <input
                  className="input"
                  placeholder="e.g. Parent / Guardian — 077..."
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="field">
            <label>Email *</label>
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

          <div className={mode === 'register' ? 'form-grid cols-2' : 'form-grid'}>
            <div className="field">
              <label>Password *</label>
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

            {mode === 'register' && (
              <div className="field">
                <label>Confirm Password *</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            )}
          </div>

          {mode === 'login' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 12, padding: '4px 6px' }}
                onClick={handleForgotPassword}
                disabled={busy}
              >
                <KeyRound size={13} /> Forgot password?
              </button>
            </div>
          )}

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
