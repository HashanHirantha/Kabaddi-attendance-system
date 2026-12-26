import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Dumbbell,
  QrCode,
  ScanLine,
  Shield,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  findPlayerByCode,
  findSessionById,
  findSessionByToken,
  markAttendance,
  subscribeAllUsers,
  subscribeSessions,
  subscribeUserAttendance,
} from '../services/db';
import { parseQrPayload } from '../utils/qr';
import { formatDateTime, GYM_FOCUS_OPTIONS, SESSION_TYPES } from '../utils/metrics';
import QrScanner from '../components/QrScanner';

export default function ScanAttendancePage() {
  const { user, profile, isStaff } = useAuth();
  const [mode, setMode] = useState('player-scan'); // 'player-scan' | 'coach-gate'
  const [sessions, setSessions] = useState([]);
  const [users, setUsers] = useState([]);
  const [myAttendance, setMyAttendance] = useState([]);

  const [manualCode, setManualCode] = useState('');
  const [gymFocus, setGymFocus] = useState(GYM_FOCUS_OPTIONS[0]);
  const [gymDuration, setGymDuration] = useState('60');
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const [status, setStatus] = useState(null); // { tone: 'success' | 'error' | 'info', text }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.uid) return undefined;
    const u1 = subscribeSessions((list) => {
      setSessions(list);
      setSelectedSessionId((prev) => prev || list.find((s) => s.qrActive)?.id || list[0]?.id || '');
    });
    const u2 = subscribeUserAttendance(user.uid, setMyAttendance);
    const u3 = isStaff ? subscribeAllUsers(setUsers) : () => {};
    return () => {
      u1();
      u2();
      u3();
    };
  }, [user?.uid, isStaff]);

  const activeGymSessions = useMemo(
    () => sessions.filter((s) => s.type === 'gym' && s.qrActive),
    [sessions]
  );

  async function processPlayerSelfCheckIn(rawInput) {
    setBusy(true);
    setStatus(null);
    try {
      const parsed = parseQrPayload(rawInput);
      if (!parsed) {
        throw new Error('Could not read QR code. Try scanning again or enter the 6-character code.');
      }

      let session = null;
      if (parsed.kind === 'session') {
        session = await findSessionById(parsed.sessionId);
        if (!session) throw new Error('Session not found.');
        if (session.qrToken !== parsed.token) {
          throw new Error('This QR code has expired or been rotated by the coach. Scan the latest QR.');
        }
      } else if (parsed.kind === 'session-token') {
        session = await findSessionByToken(parsed.token);
        if (!session) throw new Error(`No session found with code "${parsed.token}".`);
      } else {
        throw new Error('That looks like a Player ID QR. Switch to Coach Gate Scanner to scan players.');
      }

      if (!session.qrActive) {
        throw new Error(`Attendance is currently closed for "${session.title}". Ask your coach to reopen QR check-in.`);
      }

      const res = await markAttendance({
        session,
        player: profile,
        method: 'qr-self',
        markedByUid: user.uid,
        gymFocus: session.type === 'gym' ? gymFocus : '',
        gymDurationMin: session.type === 'gym' ? Number(gymDuration) || 60 : null,
      });

      if (res.alreadyCheckedIn) {
        setStatus({
          tone: 'info',
          text: `You are already checked in for "${session.title}" (${session.date}).`,
        });
      } else {
        setStatus({
          tone: 'success',
          text: `Attendance marked for "${session.title}" (${SESSION_TYPES[session.type]?.shortLabel || session.type})!`,
        });
      }
      setManualCode('');
    } catch (err) {
      setStatus({ tone: 'error', text: err.message || 'Check-in failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function processCoachGateScan(rawInput) {
    setBusy(true);
    setStatus(null);
    try {
      const session = sessions.find((s) => s.id === selectedSessionId);
      if (!session) {
        throw new Error('Select a session first before scanning player badges.');
      }

      const parsed = parseQrPayload(rawInput);
      if (!parsed) throw new Error('Invalid QR code.');

      let targetPlayer = null;
      if (parsed.kind === 'player') {
        targetPlayer = users.find((u) => u.uid === parsed.uid);
      } else if (parsed.kind === 'player-code') {
        targetPlayer = users.find((u) => u.playerCode === parsed.code) || (await findPlayerByCode(parsed.code));
      } else {
        throw new Error('Scan a player personal QR badge (from their Profile page) or enter KBD-XXXXX code.');
      }

      if (!targetPlayer) {
        throw new Error('Player account not found in team roster.');
      }

      const res = await markAttendance({
        session,
        player: targetPlayer,
        method: 'qr-coach',
        markedByUid: user.uid,
        gymFocus: session.type === 'gym' ? gymFocus : '',
        gymDurationMin: session.type === 'gym' ? Number(gymDuration) || 60 : null,
      });

      if (res.alreadyCheckedIn) {
        setStatus({
          tone: 'info',
          text: `${targetPlayer.displayName} is already marked present for "${session.title}".`,
        });
      } else {
        setStatus({
          tone: 'success',
          text: `Marked ${targetPlayer.displayName} (#${targetPlayer.jerseyNumber || '—'}) present for "${session.title}"!`,
        });
      }
      setManualCode('');
    } catch (err) {
      setStatus({ tone: 'error', text: err.message || 'Unable to mark player attendance.' });
    } finally {
      setBusy(false);
    }
  }

  function handleScan(decoded) {
    if (busy) return;
    if (mode === 'coach-gate') {
      processCoachGateScan(decoded);
    } else {
      processPlayerSelfCheckIn(decoded);
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleScan(manualCode.trim());
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">QR Attendance & Gym Check-In</h1>
          <p className="page-subtitle">
            Scan the session QR code for Mat Practice, Gym Workouts, or Practice Matches.
          </p>
        </div>
      </div>

      {isStaff && (
        <div className="tabs">
          <button
            type="button"
            className={`tab${mode === 'player-scan' ? ' active' : ''}`}
            onClick={() => {
              setMode('player-scan');
              setStatus(null);
            }}
          >
            <QrCode size={16} /> Scan Session QR (Self)
          </button>
          <button
            type="button"
            className={`tab${mode === 'coach-gate' ? ' active' : ''}`}
            onClick={() => {
              setMode('coach-gate');
              setStatus(null);
            }}
          >
            <Shield size={16} /> Coach Gate Scanner (Scan Players)
          </button>
        </div>
      )}

      {status && (
        <div className={`alert alert-${status.tone}`}>
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>{status.text}</div>
        </div>
      )}

      <div className="grid-2">
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="section-title">
            <ScanLine size={18} color="#f97316" />
            {mode === 'coach-gate' ? 'Scan Player ID Badge' : 'Scan Coach Session QR'}
          </h2>

          {mode === 'coach-gate' && (
            <div className="field">
              <label>Select Active Session</label>
              <select
                className="select"
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{SESSION_TYPES[s.type]?.shortLabel}] {s.title} — {s.date}
                  </option>
                ))}
              </select>
            </div>
          )}

          <QrScanner
            onScan={handleScan}
            hint={
              mode === 'coach-gate'
                ? 'Point camera at each arriving player’s personal QR code'
                : 'Point camera at the QR displayed by your Coach or at the Gym desk'
            }
          />

          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              className="input mono"
              placeholder={mode === 'coach-gate' ? 'Or enter player code (KBD-XXXXX)' : 'Or enter 6-letter session code'}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !manualCode.trim()}>
              {busy ? '...' : 'Submit'}
            </button>
          </form>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="section-title">
            <Dumbbell size={18} color="#10b981" /> Gym Workout Details
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
            When checking into a <strong>Gym</strong> session, select your workout focus below before scanning so your
            AI Coach can track your strength & conditioning balance.
          </p>

          <div className="form-grid">
            <div className="field">
              <label>Gym Workout Focus</label>
              <select className="select" value={gymFocus} onChange={(e) => setGymFocus(e.target.value)}>
                {GYM_FOCUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Planned Duration (minutes)</label>
              <input
                className="input"
                type="number"
                min="15"
                max="180"
                value={gymDuration}
                onChange={(e) => setGymDuration(e.target.value)}
              />
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Active Gym Sessions</div>
            {activeGymSessions.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No active gym sessions right now. Coach/Admin can create one in the Admin Hub.
              </div>
            ) : (
              <div className="list-stack">
                {activeGymSessions.slice(0, 4).map((s) => {
                  const done = myAttendance.some((a) => a.sessionId === s.id);
                  return (
                    <div key={s.id} className="list-row">
                      <div>
                        <strong style={{ fontSize: 13.5 }}>{s.title}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {formatDateTime(s.date, s.startTime)} · {s.location}
                        </div>
                      </div>
                      {done ? (
                        <span className="badge badge-emerald">
                          <UserCheck size={13} /> Done
                        </span>
                      ) : (
                        <span className="badge badge-orange">Scan Gym QR</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
