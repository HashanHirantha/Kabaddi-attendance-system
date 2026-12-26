import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeAllUsers,
  subscribeSessions,
  subscribeUserAttendance,
} from '../services/db';
import {
  formatDateTime,
  getCountdownLabel,
  getSessionStartDate,
  SESSION_TYPES,
} from '../utils/metrics';
import { buildWhatsAppReminderText, downloadSessionIcs } from '../services/reminders';
import { buildWhatsAppDirectShareUrl, formatWeeklyDaysLabel } from '../services/broadcast';

export default function ScheduleMatchesPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [users, setUsers] = useState([]);
  const [myAttendance, setMyAttendance] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'practice' | 'gym' | 'match'
  const [copiedId, setCopiedId] = useState('');

  useEffect(() => {
    if (!user?.uid) return undefined;
    const u1 = subscribeSessions(setSessions);
    const u2 = subscribeAllUsers(setUsers);
    const u3 = subscribeUserAttendance(user.uid, setMyAttendance);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [user?.uid]);

  const userMap = useMemo(() => {
    const map = {};
    for (const u of users) map[u.uid] = u;
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    return sessions
      .filter((s) => (filter === 'all' ? true : s.type === filter))
      .sort((a, b) => {
        const da = getSessionStartDate(a)?.getTime() || 0;
        const db = getSessionStartDate(b)?.getTime() || 0;
        return db - da;
      });
  }, [sessions, filter]);

  async function handleShare(session) {
    const text = buildWhatsAppReminderText(session);
    if (navigator.share) {
      try {
        await navigator.share({ title: session.title, text });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(text);
    setCopiedId(session.id);
    setTimeout(() => setCopiedId(''), 2500);
  }

  function renderTeamBox(team, label) {
    if (!team) return null;
    const playing7 = (team.playing7 || []).map((uid) => userMap[uid]).filter(Boolean);
    const subs = (team.substitutes || []).map((uid) => userMap[uid]).filter(Boolean);

    return (
      <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{label}</div>
            <strong style={{ fontSize: 15 }}>{team.name || label}</strong>
          </div>
          {team.score !== null && team.score !== undefined && team.score !== '' && (
            <span className="badge badge-orange" style={{ fontSize: 15, padding: '5px 12px' }}>
              {team.score}
            </span>
          )}
        </div>

        <div>
          <div style={{ fontSize: 11.5, color: '#34d399', fontWeight: 600, marginBottom: 4 }}>
            Playing 7 ({playing7.length})
          </div>
          {playing7.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Lineup TBD</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {playing7.map((p) => (
                <span key={p.uid} className="badge badge-muted" style={{ color: 'var(--text)' }}>
                  {p.jerseyNumber ? `#${p.jerseyNumber} ` : ''}
                  {p.displayName}
                  {team.captainUid === p.uid ? ' (C)' : ''}
                </span>
              ))}
            </div>
          )}
        </div>

        {subs.length > 0 && (
          <div>
            <div style={{ fontSize: 11.5, color: '#60a5fa', fontWeight: 600, marginBottom: 4 }}>
              Substitutes ({subs.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {subs.map((p) => (
                <span key={p.uid} className="badge badge-blue">
                  {p.displayName}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Practice Dates, Gym & Match Lineups</h1>
          <p className="page-subtitle">
            View upcoming training schedules, save calendar alarms, and check selected match squads.
          </p>
        </div>
      </div>

      <div className="tabs">
        {[
          { id: 'all', label: 'All Events' },
          { id: 'practice', label: 'Mat Practice' },
          { id: 'gym', label: 'Gym Sessions' },
          { id: 'match', label: 'Practice Matches' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab${filter === t.id ? ' active' : ''}`}
            onClick={() => setFilter(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <Calendar size={30} style={{ marginBottom: 8, opacity: 0.6 }} />
          <div>No sessions found in this category yet.</div>
        </div>
      ) : (
        <div className="list-stack">
          {filtered.map((s) => {
            const meta = SESSION_TYPES[s.type] || SESSION_TYPES.practice;
            const checkedIn = myAttendance.some((a) => a.sessionId === s.id);
            const countdown = getCountdownLabel(getSessionStartDate(s));

            return (
              <article key={s.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 5 }}>
                      <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                      <span className="badge badge-amber">{countdown}</span>
                      {checkedIn && (
                        <span className="badge badge-emerald">
                          <CheckCircle2 size={12} /> Attended
                        </span>
                      )}
                      {s.qrActive && <span className="badge badge-purple">QR Open</span>}
                      {s.recurringBroadcast?.enabled && (
                        <span className="badge badge-emerald">
                          <BellRing size={12} /> Weekly Auto: {formatWeeklyDaysLabel(s.recurringBroadcast.days)} ·{' '}
                          {s.recurringBroadcast.time}
                        </span>
                      )}
                    </div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>{s.title}</h2>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--text-muted)',
                        marginTop: 4,
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <span>
                        {formatDateTime(s.date, s.startTime)}
                        {s.endTime ? ` – ${s.endTime}` : ''}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={14} /> {s.location}
                      </span>
                    </div>
                  </div>

                  <div className="row-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadSessionIcs(s)}>
                      <CalendarPlus size={15} /> Add Alarm (.ics)
                    </button>
                    <a
                      href={buildWhatsAppDirectShareUrl(s, users)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-emerald btn-sm"
                    >
                      <ExternalLink size={15} /> WhatsApp
                    </a>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleShare(s)}>
                      <Share2 size={15} /> {copiedId === s.id ? 'Copied!' : 'Share'}
                    </button>
                  </div>
                </div>

                {s.notes && (
                  <div style={{ fontSize: 13.5, color: 'var(--text-soft)', lineHeight: 1.5 }}>{s.notes}</div>
                )}

                {s.type === 'match' && s.teams && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                    <div className="section-title" style={{ marginBottom: 10, fontSize: 14.5 }}>
                      <Trophy size={16} color="#3b82f6" /> Match Squads & Playing 7
                    </div>
                    <div className="grid-2">
                      {renderTeamBox(s.teams.teamA, s.matchType === 'external' ? 'Our Squad' : 'Team A')}
                      {s.matchType === 'external' ? (
                        <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                            Opponent Team
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 16 }}>{s.opponentName || 'Visiting Kabaddi Club'}</strong>
                            {s.teams.teamB?.score !== null &&
                              s.teams.teamB?.score !== undefined &&
                              s.teams.teamB?.score !== '' && (
                                <span className="badge badge-blue" style={{ fontSize: 15, padding: '5px 12px' }}>
                                  {s.teams.teamB.score}
                                </span>
                              )}
                          </div>
                          {s.opponentNotes && (
                            <div style={{ fontSize: 12.5, color: 'var(--text-soft)', lineHeight: 1.45 }}>
                              {s.opponentNotes}
                            </div>
                          )}
                          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Users size={14} /> Practice Match vs Opponent Team
                          </div>
                        </div>
                      ) : (
                        renderTeamBox(s.teams.teamB, 'Team B')
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
