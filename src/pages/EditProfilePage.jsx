import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Scale,
  Shield,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { updateUserProfile } from '../services/db';
import {
  BLOOD_GROUP_OPTIONS,
  calculateBmi,
  DOMINANT_SIDES,
  EXPERIENCE_LEVELS,
  GENDER_OPTIONS,
  getBmiInfo,
  getHealthyWeightRange,
  getKabaddiWeightBracket,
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

function mapFirebasePasswordError(err) {
  const code = err?.code || '';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'Current password is incorrect.';
  }
  if (code === 'auth/weak-password') {
    return 'New password is too weak. Use at least 6 characters.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'For security, please sign out and sign back in, then change your password.';
  }
  return err?.message?.replace('Firebase: ', '') || 'Could not update password.';
}

export default function EditProfilePage() {
  const { user, profile, updateAuthDisplayName, changeUserPassword, sendPasswordReset } = useAuth();

  const [form, setForm] = useState({
    displayName: '',
    registrationNo: '',
    facultyBatch: '',
    gender: 'Male',
    dateOfBirth: '',
    age: '',
    bloodGroup: '',
    phone: '',
    emergencyContact: '',
    position: 'All-Rounder',
    jerseyNumber: '',
    experienceLevel: 'Intermediate',
    dominantSide: 'Right',
    heightCm: '',
    weightKg: '',
    targetWeightKg: '',
    medicalNotes: '',
    bio: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState(null); // { tone, text }

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState(null); // { tone, text }

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  useEffect(() => {
    if (!profile) return;
    setForm({
      displayName: profile.displayName || '',
      registrationNo: profile.registrationNo || '',
      facultyBatch: profile.facultyBatch || '',
      gender: profile.gender || 'Male',
      dateOfBirth: profile.dateOfBirth || '',
      age: profile.age || '',
      bloodGroup: profile.bloodGroup || '',
      phone: profile.phone || '',
      emergencyContact: profile.emergencyContact || '',
      position: profile.position || 'All-Rounder',
      jerseyNumber: profile.jerseyNumber || '',
      experienceLevel: profile.experienceLevel || 'Intermediate',
      dominantSide: profile.dominantSide || 'Right',
      heightCm: profile.heightCm || '',
      weightKg: profile.weightKg || '',
      targetWeightKg: profile.targetWeightKg || '',
      medicalNotes: profile.medicalNotes || '',
      bio: profile.bio || '',
    });
  }, [profile]);

  const liveBmi = calculateBmi(form.weightKg, form.heightCm);
  const bmiInfo = getBmiInfo(liveBmi);
  const healthyRange = getHealthyWeightRange(form.heightCm);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const cleanName = form.displayName.trim();
      if (!cleanName) throw new Error('Full Name cannot be empty.');

      await updateUserProfile(user.uid, {
        displayName: cleanName,
        registrationNo: form.registrationNo.trim(),
        facultyBatch: form.facultyBatch.trim(),
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        age: form.age ? Number(form.age) : computeAgeFromDob(form.dateOfBirth) ? Number(computeAgeFromDob(form.dateOfBirth)) : null,
        bloodGroup: form.bloodGroup,
        phone: form.phone.trim(),
        emergencyContact: form.emergencyContact.trim(),
        position: form.position,
        jerseyNumber: form.jerseyNumber.trim(),
        experienceLevel: form.experienceLevel,
        dominantSide: form.dominantSide,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
        targetWeightKg: form.targetWeightKg ? Number(form.targetWeightKg) : null,
        medicalNotes: form.medicalNotes.trim(),
        bio: form.bio.trim(),
      });

      await updateAuthDisplayName(cleanName);
      setProfileStatus({ tone: 'success', text: 'Profile, registration info, and BMI updated successfully!' });
    } catch (err) {
      setProfileStatus({ tone: 'error', text: err.message || 'Failed to save profile.' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPasswordStatus(null);

    if (newPassword.length < 6) {
      setPasswordStatus({ tone: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ tone: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    if (hasPasswordProvider && !currentPassword) {
      setPasswordStatus({ tone: 'error', text: 'Please enter your current password.' });
      return;
    }

    setSavingPassword(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus({
        tone: 'success',
        text: hasPasswordProvider
          ? 'Password updated successfully!'
          : 'Password set! You can now sign in with Email/Password as well as Google.',
      });
    } catch (err) {
      setPasswordStatus({ tone: 'error', text: mapFirebasePasswordError(err) });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSendResetEmail() {
    setPasswordStatus(null);
    setSavingPassword(true);
    try {
      await sendPasswordReset(user?.email);
      setPasswordStatus({
        tone: 'info',
        text: `Password reset email sent to ${user?.email}. Check your inbox or spam folder.`,
      });
    } catch (err) {
      setPasswordStatus({ tone: 'error', text: mapFirebasePasswordError(err) });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Edit Profile &amp; Account Settings</h1>
          <p className="page-subtitle">
            Update all registration details, physical/BMI profile, and manage your account password.
          </p>
        </div>
        <Link to="/profile" className="btn btn-secondary btn-sm">
          ← Back to BMI &amp; Growth
        </Link>
      </div>

      <form onSubmit={handleSaveProfile} className="list-stack" style={{ gap: 18 }}>
        {/* Section 1: Personal & Registration Details */}
        <section className="card">
          <h2 className="section-title" style={{ marginBottom: 14 }}>
            <User size={18} color="#f97316" /> Personal &amp; Registration Information
          </h2>

          <div className="form-grid">
            <div className="form-grid cols-2">
              <div className="field">
                <label>Full Name *</label>
                <input
                  className="input"
                  required
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Account Email</label>
                <input className="input" value={profile?.email || user?.email || ''} disabled />
              </div>
            </div>

            <div className="form-grid cols-2">
              <div className="field">
                <label>Student / Registration No.</label>
                <input
                  className="input"
                  placeholder="e.g. E/21/123"
                  value={form.registrationNo}
                  onChange={(e) => setForm({ ...form, registrationNo: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Faculty / Batch / Squad</label>
                <input
                  className="input"
                  placeholder="e.g. E'Fac · E21"
                  value={form.facultyBatch}
                  onChange={(e) => setForm({ ...form, facultyBatch: e.target.value })}
                />
              </div>
            </div>

            <div className="form-grid cols-3">
              <div className="field">
                <label>Gender</label>
                <select
                  className="select"
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  {GENDER_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Date of Birth</label>
                <input
                  className="input"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => {
                    const dob = e.target.value;
                    const derivedAge = computeAgeFromDob(dob);
                    setForm({ ...form, dateOfBirth: dob, age: derivedAge || form.age });
                  }}
                />
              </div>
              <div className="field">
                <label>Age</label>
                <input
                  className="input"
                  type="number"
                  min="10"
                  max="65"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                />
              </div>
            </div>

            <div className="form-grid cols-3">
              <div className="field">
                <label>Blood Group</label>
                <select
                  className="select"
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                >
                  {BLOOD_GROUP_OPTIONS.map((b) => (
                    <option key={b || 'none'} value={b}>
                      {b || 'Not set'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Phone / WhatsApp Number</label>
                <input
                  className="input"
                  placeholder="e.g. 94771234567"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Emergency Contact</label>
                <input
                  className="input"
                  placeholder="Name & phone number"
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Kabaddi & Physical Metrics */}
        <section className="card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <h2 className="section-title">
              <Activity size={18} color="#10b981" /> Kabaddi Role &amp; Physical Profile
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className={`badge badge-${bmiInfo.tone}`}>
                <Scale size={13} /> BMI: {liveBmi ?? '—'} ({bmiInfo.label})
              </span>
              <span className="badge badge-blue">{getKabaddiWeightBracket(form.weightKg)}</span>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-grid cols-3">
              <div className="field">
                <label>Kabaddi Position</label>
                <select
                  className="select"
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                >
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
                  value={form.jerseyNumber}
                  onChange={(e) => setForm({ ...form, jerseyNumber: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Experience Level</label>
                <select
                  className="select"
                  value={form.experienceLevel}
                  onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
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
                  value={form.heightCm}
                  onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Weight (kg)</label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  min="30"
                  max="150"
                  value={form.weightKg}
                  onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Target Weight (kg){healthyRange ? ` · Ideal ${healthyRange.min}-${healthyRange.max}` : ''}</label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={form.targetWeightKg}
                  onChange={(e) => setForm({ ...form, targetWeightKg: e.target.value })}
                />
              </div>
            </div>

            <div className="form-grid cols-2">
              <div className="field">
                <label>Dominant Hand / Foot</label>
                <select
                  className="select"
                  value={form.dominantSide}
                  onChange={(e) => setForm({ ...form, dominantSide: e.target.value })}
                >
                  {DOMINANT_SIDES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Injury / Medical Notes (visible to coaches)</label>
                <input
                  className="input"
                  placeholder="e.g. Right ankle taping needed, no allergies"
                  value={form.medicalNotes}
                  onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label>Personal Goals / Bio</label>
              <textarea
                className="textarea"
                placeholder="e.g. Build explosive raid speed and stay at 72kg before inter-university tournament..."
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>

            {profileStatus && (
              <div className={`alert alert-${profileStatus.tone}`}>
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>{profileStatus.text}</div>
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </div>
        </section>
      </form>

      {/* Section 3: Change Password / Account Security */}
      <section className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 className="section-title">
              <KeyRound size={18} color="#f59e0b" /> {hasPasswordProvider ? 'Change Password' : 'Set Account Password'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              {hasPasswordProvider
                ? 'Verify your current password to set a new password.'
                : 'You signed in with Google. You can also set a password below to sign in with Email & Password.'}
            </p>
          </div>
          <span className="badge badge-muted">
            <Shield size={12} /> Role: {(profile?.role || 'player').toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleChangePassword} className="form-grid">
          {hasPasswordProvider && (
            <div className="field">
              <label>Current Password</label>
              <input
                className="input"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Enter your current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
          )}

          <div className="form-grid cols-2">
            <div className="field">
              <label>New Password (min 6 characters)</label>
              <input
                className="input"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Confirm New Password</label>
              <input
                className="input"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          {passwordStatus && (
            <div className={`alert alert-${passwordStatus.tone}`}>{passwordStatus.text}</div>
          )}

          <div className="row-actions">
            <button type="submit" className="btn btn-primary" disabled={savingPassword}>
              <KeyRound size={15} />{' '}
              {savingPassword
                ? 'Updating...'
                : hasPasswordProvider
                ? 'Update Password'
                : 'Set Password'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleSendResetEmail}
              disabled={savingPassword}
            >
              Send Password Reset Email
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
