import React, { useEffect, useMemo, useState } from 'react';
import {
  Dumbbell,
  KeyRound,
  Settings,
  Sparkles,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteAiReport,
  saveAiReport,
  subscribeAiReports,
  subscribeGrowthLogs,
  subscribeSessions,
  subscribeUserAttendance,
} from '../services/db';
import {
  generatePerformanceCoaching,
  getSavedGeminiConfig,
  saveLocalGeminiConfig,
} from '../services/gemini';
import { computeAttendanceStats } from '../utils/metrics';

const QUICK_GOALS = [
  'Improve raid speed, footwork & bonus-line agility',
  'Build explosive lower-body power & ankle-hold grip strength in the gym',
  'Optimize BMI to stay lean & powerful inside my Kabaddi weight class',
  'Boost late-match 40-minute stamina & recovery between raids',
];

export default function AiCoachPage() {
  const { user, profile } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [growthLogs, setGrowthLogs] = useState([]);
  const [reports, setReports] = useState([]);
  const [activeReportId, setActiveReportId] = useState(null);

  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('gemini-3.5-flash-lite');
  const [configInfo, setConfigInfo] = useState(() => getSavedGeminiConfig());

  useEffect(() => {
    const cfg = getSavedGeminiConfig();
    setConfigInfo(cfg);
    setModelInput(cfg.model || 'gemini-3.5-flash-lite');
  }, []);

  useEffect(() => {
    if (!user?.uid) return undefined;
    const u1 = subscribeSessions(setSessions);
    const u2 = subscribeUserAttendance(user.uid, setAttendance);
    const u3 = subscribeGrowthLogs(user.uid, setGrowthLogs);
    const u4 = subscribeAiReports(user.uid, (list) => {
      setReports(list);
      setActiveReportId((prev) => prev || list[0]?.id || null);
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user?.uid]);

  const stats = useMemo(
    () => computeAttendanceStats(sessions, attendance, user?.uid),
    [sessions, attendance, user?.uid]
  );

  const recentGymLogs = useMemo(
    () => attendance.filter((a) => a.sessionType === 'gym'),
    [attendance]
  );

  const activeReport = useMemo(
    () => reports.find((r) => r.id === activeReportId) || reports[0] || null,
    [reports, activeReportId]
  );

  function handleSaveKey(e) {
    e.preventDefault();
    saveLocalGeminiConfig(apiKeyInput, modelInput);
    setConfigInfo(getSavedGeminiConfig());
    setApiKeyInput('');
    setShowKeyConfig(false);
    setError('');
  }

  async function handleGenerate(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const report = await generatePerformanceCoaching({
        firebaseUser: user,
        profile,
        growthLogs,
        attendanceStats: stats,
        recentGymLogs,
        goal: goal.trim() || profile?.bio || QUICK_GOALS[0],
      });
      const newId = await saveAiReport(user.uid, report);
      setActiveReportId(newId);
    } catch (err) {
      setError(err.message || 'Could not generate Gemini recommendation.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Personal AI Kabaddi Coach</h1>
          <p className="page-subtitle">
            Powered by Gemini AI — analyzes your BMI, gym attendance, mat consistency, and growth metrics.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowKeyConfig((v) => !v)}
        >
          <Settings size={15} /> {configInfo.apiKey ? 'Gemini Key Ready' : 'Set Gemini API Key'}
        </button>
      </div>

      {(!configInfo.apiKey || showKeyConfig) && (
        <section className="card">
          <h2 className="section-title" style={{ marginBottom: 10 }}>
            <KeyRound size={17} color="#f59e0b" /> Gemini API Configuration
          </h2>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-muted)' }}>
            {configInfo.hasEnvKey
              ? 'An API key is configured in .env. You can optionally override it locally in this browser below.'
              : 'Paste your Gemini API key from Google AI Studio (stored only in this browser) or add VITE_GEMINI_API_KEY in .env.'}
          </p>
          <form onSubmit={handleSaveKey} className="form-grid cols-2">
            <div className="field">
              <label>Gemini API Key</label>
              <input
                className="input mono"
                type="password"
                placeholder="AIza... or AQ...."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Model ID</label>
              <input
                className="input mono"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                placeholder="gemini-3.5-flash-lite"
              />
            </div>
            <div className="row-actions">
              <button type="submit" className="btn btn-primary btn-sm">
                Save Locally
              </button>
              {configInfo.hasLocalKey && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    saveLocalGeminiConfig('', modelInput);
                    setConfigInfo(getSavedGeminiConfig());
                  }}
                >
                  Clear Local Override
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="card">
        <h2 className="section-title" style={{ marginBottom: 12 }}>
          <Sparkles size={18} color="#f97316" /> Generate Individual Performance Plan
        </h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <span className="badge badge-blue">Position: {profile?.position || 'All-Rounder'}</span>
          <span className="badge badge-emerald">BMI: {profile?.bmi ?? 'Not set'}</span>
          <span className="badge badge-orange">Attendance: {stats.ratePct}%</span>
          <span className="badge badge-purple">Gym Sessions: {stats.gymAttended}</span>
          <span className="badge badge-muted">Growth Logs: {growthLogs.length}</span>
        </div>

        <form onSubmit={handleGenerate} className="form-grid">
          <div className="field">
            <label>What do you want to improve over the next 2 weeks?</label>
            <textarea
              className="textarea"
              placeholder="e.g. Improve hand touch speed, add 10kg to my squat, and stay under 75kg..."
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {QUICK_GOALS.map((g) => (
              <button
                key={g}
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 12 }}
                onClick={() => setGoal(g)}
              >
                {g}
              </button>
            ))}
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Sparkles size={17} /> {loading ? 'Analyzing Your Stats with Gemini...' : 'Generate Personal Coaching Plan'}
            </button>
          </div>
        </form>
      </section>

      {activeReport ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <span className="badge badge-orange" style={{ marginBottom: 6 }}>
                Gemini Coach · {activeReport.model}
              </span>
              <h2 style={{ margin: 0, fontSize: 21 }}>{activeReport.headline || 'Personalized Performance Plan'}</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                Generated {new Date(activeReport.createdAt).toLocaleString()} · Goal: {activeReport.goal}
              </div>
            </div>
            {activeReport.readinessScore != null && (
              <div className="card-subtle" style={{ textAlign: 'center', minWidth: 112 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Readiness</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: '#34d399' }}>
                  {activeReport.readinessScore}
                  <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>/100</span>
                </div>
              </div>
            )}
          </div>

          {activeReport.bmiAssessment && (
            <div className="alert alert-info">
              <div>
                <strong>BMI & Body Composition Advice:</strong> {activeReport.bmiAssessment}
              </div>
            </div>
          )}

          <div className="grid-2">
            {activeReport.strengths?.length > 0 && (
              <div className="card-subtle">
                <h3 className="section-title" style={{ marginBottom: 8, color: '#34d399' }}>
                  <Zap size={16} /> Your Strengths
                </h3>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.65, fontSize: 13.5 }}>
                  {activeReport.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeReport.focusAreas?.length > 0 && (
              <div className="card-subtle">
                <h3 className="section-title" style={{ marginBottom: 8, color: '#fb923c' }}>
                  <Target size={16} /> Priority Improvements
                </h3>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.65, fontSize: 13.5 }}>
                  {activeReport.focusAreas.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {activeReport.gymPlan?.length > 0 && (
            <div>
              <h3 className="section-title" style={{ marginBottom: 10 }}>
                <Dumbbell size={17} color="#10b981" /> Recommended Gym & Strength Plan
              </h3>
              <div className="grid-2">
                {activeReport.gymPlan.map((day, idx) => (
                  <div key={idx} className="card-subtle">
                    <div style={{ fontWeight: 700, marginBottom: 6, color: '#34d399' }}>{day.day}</div>
                    <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6, fontSize: 13.5 }}>
                      {(day.exercises || []).map((ex, i) => (
                        <li key={i}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeReport.matDrills?.length > 0 && (
            <div>
              <h3 className="section-title" style={{ marginBottom: 10 }}>
                Mat & Kabaddi Skill Drills
              </h3>
              <div className="list-stack">
                {activeReport.matDrills.map((d, idx) => (
                  <div key={idx} className="list-row">
                    <div>
                      <strong>{d.drill}</strong>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{d.purpose}</div>
                    </div>
                    <span className="badge badge-orange">{d.prescription}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeReport.nutritionGuide && (
            <div className="card-subtle">
              <h3 className="section-title" style={{ marginBottom: 8 }}>Nutrition & Recovery Guide</h3>
              <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-soft)' }}>
                <div><strong>Daily Target:</strong> {activeReport.nutritionGuide.dailyTarget}</div>
                <div><strong>Hydration:</strong> {activeReport.nutritionGuide.hydration}</div>
                <div><strong>Pre / Post Practice:</strong> {activeReport.nutritionGuide.prePostWorkout}</div>
              </div>
            </div>
          )}

          {activeReport.weeklyTargets?.length > 0 && (
            <div>
              <h3 className="section-title" style={{ marginBottom: 8 }}>7–14 Day Measurable Targets</h3>
              <div className="grid-2">
                {activeReport.weeklyTargets.map((t, i) => (
                  <div key={i} className="card-subtle" style={{ fontSize: 13.5 }}>
                    ✓ {t}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeReport.coachNote && (
            <div style={{ fontSize: 14, fontStyle: 'italic', color: '#fde68a', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              “{activeReport.coachNote}”
            </div>
          )}
        </section>
      ) : (
        <div className="card empty-state">
          No AI coaching plans yet. Enter your current focus above and let Gemini build a personalized Kabaddi & Gym
          roadmap from your BMI, attendance, and growth logs.
        </div>
      )}

      {reports.length > 1 && (
        <section className="card">
          <h3 className="section-title" style={{ marginBottom: 10 }}>Past AI Coaching Reports</h3>
          <div className="list-stack">
            {reports.map((r) => (
              <div key={r.id} className="list-row">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ textAlign: 'left', justifyContent: 'flex-start', flex: 1 }}
                  onClick={() => setActiveReportId(r.id)}
                >
                  <strong>{r.headline || 'Coaching Plan'}</strong>
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                    · {new Date(r.createdAt).toLocaleDateString()}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => deleteAiReport(user.uid, r.id)}
                  aria-label="Delete report"
                >
                  <Trash2 size={14} color="#f87171" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
