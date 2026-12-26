import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  Calendar,
  Dumbbell,
  Flame,
  QrCode,
  Scale,
  Sparkles,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeReminders,
  subscribeSessions,
  subscribeUserAttendance,
} from '../services/db';
import {
  computeAttendanceStats,
  formatDateTime,
  getBmiInfo,
  getKabaddiWeightBracket,
  getSessionStartDate,
  SESSION_TYPES,
} from '../utils/metrics';
import { checkAndFireDueReminders } from '../services/reminders';
import ReminderBanner from '../components/ReminderBanner';

export default function DashboardPage() {
  const { user, profile, isStaff } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [myAttendance, setMyAttendance] = useState([]);
  const [reminders, setReminders] = useState([]);

  useEffect(() => {
    if (!user?.uid) return undefined;
    const unsubSessions = subscribeSessions(setSessions);
    const unsubAtt = subscribeUserAttendance(user.uid, setMyAttendance);
    const unsubRem = subscribeReminders(setReminders);
    return () => {
      unsubSessions();
      unsubAtt();
      unsubRem();
    };
  }, [user?.uid]);

  useEffect(() => {
    if (sessions.length > 0) {
      checkAndFireDueReminders(sessions);
    }
  }, [sessions]);

  const upcomingSessions = useMemo(() => {
    const now = Date.now() - 2 * 3600 * 1000;
    return [...sessions]
      .filter((s) => {
        const dt = getSessionStartDate(s);
        return dt && dt.getTime() >= now;
      })
      .sort((a, b) => getSessionStartDate(a) - getSessionStartDate(b));
  }, [sessions]);

  const nextSession = upcomingSessions[0] || null;
  const stats = useMemo(
    () => computeAttendanceStats(sessions, myAttendance, user?.uid),
    [sessions, myAttendance, user?.uid]
  );
  const bmiInfo = getBmiInfo(profile?.bmi);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {profile?.displayName?.split(' ')[0] || 'Athlete'}</h1>
          <p className="page-subtitle">
            {profile?.position || 'All-Rounder'}
            {profile?.jerseyNumber ? ` · #${profile.jerseyNumber}` : ''} ·{' '}
            {getKabaddiWeightBracket(profile?.weightKg)}
          </p>
        </div>
        <div className="row-actions">
          <Link to="/scan" className="btn btn-primary">
            <QrCode size={17} /> Scan QR Check-In
          </Link>
          <Link to="/coach" className="btn btn-secondary">
            <Sparkles size={16} /> AI Coach
          </Link>
        </div>
      </div>

      <ReminderBanner nextSession={nextSession} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            <span>Attendance Rate</span>
            <Activity size={16} color="#f97316" />
          </div>
          <div className="stat-value">{stats.ratePct}%</div>
          <div className="stat-foot">
            {stats.practiceAttended} Mat · {stats.matchAttended} Matches
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Gym Attendance</span>
            <Dumbbell size={16} color="#10b981" />
          </div>
          <div className="stat-value" style={{ color: '#34d399' }}>
            {stats.gymAttended}
          </div>
          <div className="stat-foot">Gym completion: {stats.gymRatePct}%</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Current BMI</span>
            <Scale size={16} color="#3b82f6" />
          </div>
          <div className="stat-value">{profile?.bmi ?? '—'}</div>
          <div className="stat-foot">
            {bmiInfo.label}
            {profile?.weightKg ? ` · ${profile.weightKg} kg` : ''}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Active Streak</span>
            <Flame size={16} color="#f59e0b" />
          </div>
          <div className="stat-value" style={{ color: '#fbbf24' }}>
            {stats.streak}
          </div>
          <div className="stat-foot">Recent training days</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 className="section-title">
              <Calendar size={18} color="#f97316" /> Upcoming Practice, Gym & Matches
            </h2>
            <Link to="/schedule" className="btn btn-ghost btn-sm">
              View All <ArrowRight size={14} />
            </Link>
          </div>

          {upcomingSessions.length === 0 ? (
            <div className="empty-state">
              No upcoming sessions scheduled yet.
              {isStaff && (
                <div style={{ marginTop: 10 }}>
                  <Link to="/admin" className="btn btn-primary btn-sm">
                    Schedule Practice or Match
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="list-stack">
              {upcomingSessions.slice(0, 5).map((s) => {
                const meta = SESSION_TYPES[s.type] || SESSION_TYPES.practice;
                const checkedIn = myAttendance.some((a) => a.sessionId === s.id);
                return (
                  <div key={s.id} className="list-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                        <span className={`badge ${meta.badgeClass}`}>{meta.shortLabel}</span>
                        <strong style={{ fontSize: 14 }}>{s.title}</strong>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        {formatDateTime(s.date, s.startTime)} · {s.location}
                      </div>
                    </div>
                    {checkedIn ? (
                      <span className="badge badge-emerald">Checked In</span>
                    ) : (
                      <Link to="/scan" className="btn btn-secondary btn-sm">
                        Check In
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 className="section-title">
              <Bell size={18} color="#f59e0b" /> Coach Reminders & Announcements
            </h2>
            {isStaff && (
              <Link to="/admin" className="btn btn-ghost btn-sm">
                Post <ArrowRight size={14} />
              </Link>
            )}
          </div>

          {reminders.length === 0 ? (
            <div className="empty-state">No team reminders posted yet.</div>
          ) : (
            <div className="list-stack">
              {reminders.slice(0, 5).map((r) => (
                <div key={r.id} className="card-subtle">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 14 }}>{r.title}</strong>
                    {r.priority === 'urgent' && <span className="badge badge-red">Important</span>}
                  </div>
                  <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--text-soft)', lineHeight: 1.45 }}>
                    {r.message}
                  </p>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    By {r.createdByName} · {r.sessionDate}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="section-title">
            <Trophy size={18} color="#3b82f6" /> Your Recent Attendance Log
          </h2>
          <Link to="/profile" className="btn btn-ghost btn-sm">
            BMI & Growth <ArrowRight size={14} />
          </Link>
        </div>

        {myAttendance.length === 0 ? (
          <div className="empty-state">
            No attendance check-ins yet. Scan a coach QR code at your next mat practice or gym session!
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Session</th>
                  <th>Type</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {myAttendance.slice(0, 8).map((rec) => {
                  const meta = SESSION_TYPES[rec.sessionType] || SESSION_TYPES.practice;
                  return (
                    <tr key={rec.id}>
                      <td>{rec.sessionDate}</td>
                      <td>
                        <strong>{rec.sessionTitle}</strong>
                      </td>
                      <td>
                        <span className={`badge ${meta.badgeClass}`}>{meta.shortLabel}</span>
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>
                        {rec.sessionType === 'gym' && rec.gymFocus
                          ? `${rec.gymFocus}${rec.gymDurationMin ? ` (${rec.gymDurationMin}m)` : ''}`
                          : rec.method === 'qr-coach'
                          ? 'Scanned by Coach'
                          : 'QR Check-In'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
