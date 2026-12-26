import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Edit3,
  Plus,
  QrCode,
  Scale,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import {
  addGrowthLog,
  deleteGrowthLog,
  subscribeGrowthLogs,
  updateUserProfile,
} from '../services/db';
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
  todayIsoDate,
} from '../utils/metrics';
import { encodePlayerQr } from '../utils/qr';
import QrCardModal from '../components/QrCardModal';

export default function ProfileGrowthPage() {
  const { user, profile, updateAuthDisplayName } = useAuth();
  const [growthLogs, setGrowthLogs] = useState([]);
  const [showQrModal, setShowQrModal] = useState(false);

  const [form, setForm] = useState({
    displayName: '',
    registrationNo: '',
    facultyBatch: '',
    position: 'All-Rounder',
    jerseyNumber: '',
    gender: 'Male',
    dateOfBirth: '',
    age: '',
    bloodGroup: '',
    phone: '',
    emergencyContact: '',
    experienceLevel: 'Intermediate',
    dominantSide: 'Right',
    heightCm: '',
    weightKg: '',
    targetWeightKg: '',
    medicalNotes: '',
    bio: '',
  });
  const [profileMsg, setProfileMsg] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [logForm, setLogForm] = useState({
    date: todayIsoDate(),
    heightCm: '',
    weightKg: '',
    bodyFatPct: '',
    sprint40mSec: '',
    verticalJumpCm: '',
    plankSec: '',
    squatKg: '',
    benchKg: '',
    raidRating: '7',
    tackleRating: '7',
    staminaRating: '7',
    notes: '',
  });
  const [savingLog, setSavingLog] = useState(false);
  const [logMsg, setLogMsg] = useState('');

  useEffect(() => {
    if (!profile) return;
    setForm({
      displayName: profile.displayName || '',
      registrationNo: profile.registrationNo || '',
      facultyBatch: profile.facultyBatch || '',
      position: profile.position || 'All-Rounder',
      jerseyNumber: profile.jerseyNumber || '',
      gender: profile.gender || 'Male',
      dateOfBirth: profile.dateOfBirth || '',
      age: profile.age || '',
      bloodGroup: profile.bloodGroup || '',
      phone: profile.phone || '',
      emergencyContact: profile.emergencyContact || '',
      experienceLevel: profile.experienceLevel || 'Intermediate',
      dominantSide: profile.dominantSide || 'Right',
      heightCm: profile.heightCm || '',
      weightKg: profile.weightKg || '',
      targetWeightKg: profile.targetWeightKg || '',
      medicalNotes: profile.medicalNotes || '',
      bio: profile.bio || '',
    });
    setLogForm((prev) => ({
      ...prev,
      heightCm: prev.heightCm || profile.heightCm || '',
      weightKg: prev.weightKg || profile.weightKg || '',
    }));
  }, [profile]);

  useEffect(() => {
    if (!user?.uid) return undefined;
    return subscribeGrowthLogs(user.uid, setGrowthLogs);
  }, [user?.uid]);

  const liveBmi = calculateBmi(form.weightKg, form.heightCm);
  const bmiInfo = getBmiInfo(liveBmi);
  const healthyRange = getHealthyWeightRange(form.heightCm);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const cleanName = form.displayName.trim();
      await updateUserProfile(user.uid, {
        displayName: cleanName,
        registrationNo: form.registrationNo.trim(),
        facultyBatch: form.facultyBatch.trim(),
        position: form.position,
        jerseyNumber: form.jerseyNumber.trim(),
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        age: form.age ? Number(form.age) : null,
        bloodGroup: form.bloodGroup,
        phone: form.phone.trim(),
        emergencyContact: form.emergencyContact.trim(),
        experienceLevel: form.experienceLevel,
        dominantSide: form.dominantSide,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
        targetWeightKg: form.targetWeightKg ? Number(form.targetWeightKg) : null,
        medicalNotes: form.medicalNotes.trim(),
        bio: form.bio.trim(),
      });
      await updateAuthDisplayName(cleanName);
      setProfileMsg('Profile & BMI updated!');
      setTimeout(() => setProfileMsg(''), 3000);
    } catch (err) {
      setProfileMsg(err.message || 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddGrowthLog(e) {
    e.preventDefault();
    setSavingLog(true);
    setLogMsg('');
    try {
      await addGrowthLog(user.uid, logForm);
      setLogMsg('Growth check-in logged! Charts updated.');
      setLogForm((prev) => ({
        ...prev,
        date: todayIsoDate(),
        notes: '',
      }));
      setTimeout(() => setLogMsg(''), 3500);
    } catch (err) {
      setLogMsg(err.message || 'Could not save growth log.');
    } finally {
      setSavingLog(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Athlete Profile, BMI & Personal Growth</h1>
          <p className="page-subtitle">
            Maintain your physical stats, track Kabaddi weight brackets, and log weekly athletic progress.
          </p>
        </div>
        <div className="row-actions">
          <Link to="/profile/edit" className="btn btn-secondary">
            <Edit3 size={16} /> Edit Profile &amp; Password
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => setShowQrModal(true)}>
            <QrCode size={17} /> My Player QR Badge
          </button>
        </div>
      </div>

      <div className="grid-2">
        {/* BMI Overview Card */}
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="section-title">
            <Scale size={18} color="#3b82f6" /> Live BMI & Kabaddi Weight Readiness
          </h2>

          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontSize: 42, fontWeight: 800, lineHeight: 1 }}>{liveBmi ?? '—'}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>Body Mass Index (kg/m²)</div>
            </div>
            <span className={`badge badge-${bmiInfo.tone}`}>{bmiInfo.label}</span>
          </div>

          <div>
            <div className="bmi-track">
              {liveBmi != null && (
                <div className="bmi-marker" style={{ left: `${bmiInfo.gaugePct}%` }} />
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
              <span>14</span>
              <span>18.5</span>
              <span>25</span>
              <span>30</span>
              <span>36</span>
            </div>
          </div>

          <div className="card-subtle" style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-soft)' }}>
            {bmiInfo.advice}
          </div>

          <div className="form-grid cols-2">
            <div className="card-subtle">
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Kabaddi Weight Category</div>
              <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
                {getKabaddiWeightBracket(form.weightKg)}
              </div>
            </div>
            <div className="card-subtle">
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Athletic Weight Range</div>
              <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
                {healthyRange ? `${healthyRange.min} – ${healthyRange.max} kg` : 'Enter height'}
              </div>
            </div>
          </div>
        </section>

        {/* Edit Profile Form */}
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 8 }}>
            <h2 className="section-title">
              <User size={18} color="#f97316" /> Athlete Profile Details
            </h2>
            <Link to="/profile/edit" className="btn btn-ghost btn-sm">
              Change Password →
            </Link>
          </div>

          <form onSubmit={handleSaveProfile} className="form-grid">
            <div className="form-grid cols-2">
              <div className="field">
                <label>Full Name</label>
                <input
                  className="input"
                  required
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Position</label>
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
                <label>Faculty / Batch</label>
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
                <label>Jersey #</label>
                <input
                  className="input"
                  value={form.jerseyNumber}
                  onChange={(e) => setForm({ ...form, jerseyNumber: e.target.value })}
                />
              </div>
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
            </div>

            <div className="form-grid cols-3">
              <div className="field">
                <label>Date of Birth</label>
                <input
                  className="input"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Age</label>
                <input
                  className="input"
                  type="number"
                  min="10"
                  max="60"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Phone / WhatsApp</label>
                <input
                  className="input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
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
                <label>Target Weight (kg)</label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={form.targetWeightKg}
                  onChange={(e) => setForm({ ...form, targetWeightKg: e.target.value })}
                />
              </div>
            </div>

            <div className="form-grid cols-3">
              <div className="field">
                <label>Experience</label>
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
              <div className="field">
                <label>Dominant Side</label>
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
                <label>Emergency Contact</label>
                <input
                  className="input"
                  placeholder="Name & phone"
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label>Medical / Injury Notes</label>
              <input
                className="input"
                placeholder="e.g. Right ankle taping needed"
                value={form.medicalNotes}
                onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Personal Goal / Notes</label>
              <input
                className="input"
                placeholder="e.g. Drop 3kg before district trials & improve ankle hold speed"
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>

            {profileMsg && <div className="alert alert-success">{profileMsg}</div>}

            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Profile & BMI'}
            </button>
          </form>
        </section>
      </div>

      {/* Growth Charts */}
      {growthLogs.length > 0 && (
        <div className="grid-2">
          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <TrendingUp size={18} color="#10b981" /> Weight & BMI Trend
            </h2>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <AreaChart data={growthLogs}>
                  <defs>
                    <linearGradient id="bmiGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: '#121824',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: 10,
                    }}
                  />
                  <Area type="monotone" dataKey="weightKg" name="Weight (kg)" stroke="#10b981" fill="url(#bmiGrad)" strokeWidth={2} />
                  <Line type="monotone" dataKey="bmi" name="BMI" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <Activity size={18} color="#f97316" /> Skill & Stamina Growth (1–10)
            </h2>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={growthLogs}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 10]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: '#121824',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: 10,
                    }}
                  />
                  <Line type="monotone" dataKey="raidRating" name="Raid" stroke="#f97316" strokeWidth={2} />
                  <Line type="monotone" dataKey="tackleRating" name="Tackle" stroke="#3b82f6" strokeWidth={2} />
                  <Line type="monotone" dataKey="staminaRating" name="Stamina" stroke="#10b981" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* Log New Personal Growth Checkpoint */}
      <section className="card">
        <h2 className="section-title" style={{ marginBottom: 14 }}>
          <Plus size={18} color="#10b981" /> Log Personal Growth & Fitness Test
        </h2>

        <form onSubmit={handleAddGrowthLog} className="form-grid">
          <div className="form-grid cols-3">
            <div className="field">
              <label>Date</label>
              <input
                className="input"
                type="date"
                required
                value={logForm.date}
                onChange={(e) => setLogForm({ ...logForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Weight (kg)</label>
              <input
                className="input"
                type="number"
                step="0.1"
                required
                value={logForm.weightKg}
                onChange={(e) => setLogForm({ ...logForm, weightKg: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Height (cm)</label>
              <input
                className="input"
                type="number"
                required
                value={logForm.heightCm}
                onChange={(e) => setLogForm({ ...logForm, heightCm: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label>40m Sprint (sec)</label>
              <input
                className="input"
                type="number"
                step="0.01"
                placeholder="e.g. 5.35"
                value={logForm.sprint40mSec}
                onChange={(e) => setLogForm({ ...logForm, sprint40mSec: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Vertical Jump (cm)</label>
              <input
                className="input"
                type="number"
                placeholder="e.g. 58"
                value={logForm.verticalJumpCm}
                onChange={(e) => setLogForm({ ...logForm, verticalJumpCm: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Plank Hold (sec)</label>
              <input
                className="input"
                type="number"
                placeholder="e.g. 120"
                value={logForm.plankSec}
                onChange={(e) => setLogForm({ ...logForm, plankSec: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label>Back Squat 1RM/Work (kg)</label>
              <input
                className="input"
                type="number"
                placeholder="e.g. 95"
                value={logForm.squatKg}
                onChange={(e) => setLogForm({ ...logForm, squatKg: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Bench Press (kg)</label>
              <input
                className="input"
                type="number"
                placeholder="e.g. 70"
                value={logForm.benchKg}
                onChange={(e) => setLogForm({ ...logForm, benchKg: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Body Fat % (optional)</label>
              <input
                className="input"
                type="number"
                step="0.1"
                placeholder="e.g. 14.5"
                value={logForm.bodyFatPct}
                onChange={(e) => setLogForm({ ...logForm, bodyFatPct: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label>Raid Self-Rating (1–10): {logForm.raidRating}</label>
              <input
                type="range"
                min="1"
                max="10"
                value={logForm.raidRating}
                onChange={(e) => setLogForm({ ...logForm, raidRating: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Tackle Self-Rating (1–10): {logForm.tackleRating}</label>
              <input
                type="range"
                min="1"
                max="10"
                value={logForm.tackleRating}
                onChange={(e) => setLogForm({ ...logForm, tackleRating: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Stamina Rating (1–10): {logForm.staminaRating}</label>
              <input
                type="range"
                min="1"
                max="10"
                value={logForm.staminaRating}
                onChange={(e) => setLogForm({ ...logForm, staminaRating: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label>Session / Growth Notes</label>
            <input
              className="input"
              placeholder="e.g. Felt faster on bonus attempts, right knee slightly tight"
              value={logForm.notes}
              onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
            />
          </div>

          {logMsg && <div className="alert alert-success">{logMsg}</div>}

          <button type="submit" className="btn btn-emerald" disabled={savingLog}>
            {savingLog ? 'Logging...' : 'Add Growth Entry'}
          </button>
        </form>

        {growthLogs.length > 0 && (
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Weight / BMI</th>
                  <th>40m / Jump</th>
                  <th>Squat / Bench</th>
                  <th>R / T / S</th>
                  <th>Notes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...growthLogs].reverse().map((g) => (
                  <tr key={g.id}>
                    <td>{g.date}</td>
                    <td>
                      {g.weightKg ? `${g.weightKg}kg` : '—'} / <strong>{g.bmi ?? '—'}</strong>
                    </td>
                    <td>
                      {g.sprint40mSec ? `${g.sprint40mSec}s` : '—'} / {g.verticalJumpCm ? `${g.verticalJumpCm}cm` : '—'}
                    </td>
                    <td>
                      {g.squatKg ? `${g.squatKg}kg` : '—'} / {g.benchKg ? `${g.benchKg}kg` : '—'}
                    </td>
                    <td>
                      {g.raidRating || '—'} / {g.tackleRating || '—'} / {g.staminaRating || '—'}
                    </td>
                    <td style={{ color: 'var(--text-muted)', maxWidth: 220 }}>{g.notes || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => deleteGrowthLog(user.uid, g.id)}
                        aria-label="Delete log"
                      >
                        <Trash2 size={14} color="#f87171" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <QrCardModal
        open={showQrModal}
        onClose={() => setShowQrModal(false)}
        title={`${profile?.displayName || 'Player'} — QR ID Badge`}
        subtitle="Show this QR to your coach at practice or the gym for instant gate check-in."
        qrValue={profile ? encodePlayerQr(profile) : ''}
        codeLabel="Personal Player Code"
        codeValue={profile?.playerCode}
      />
    </>
  );
}
