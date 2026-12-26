import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TEAM_NAME } from '../firebase';
import {
  createReminder,
  createSession,
  DEFAULT_MESSAGING_CONFIG,
  deleteReminder,
  deleteSession,
  markAttendance,
  removeAttendance,
  rotateSessionQrToken,
  subscribeAllAttendance,
  subscribeAllUsers,
  subscribeBroadcastLogs,
  subscribeMessagingConfig,
  subscribeReminders,
  subscribeSessions,
  updateSession,
  updateUserProfile,
} from '../services/db';
import {
  buildEditableBroadcastDraft,
  buildRecurringSessionDraft,
  buildWhatsAppDirectShareUrl,
  formatWeeklyDaysLabel,
  sendTeamBroadcast,
  sendWeeklyScheduleTest,
  syncSessionWeeklyJob,
} from '../services/broadcast';
import {
  computeAttendanceStats,
  formatDateTime,
  SESSION_TYPES,
  todayIsoDate,
} from '../utils/metrics';
import { encodeSessionQr } from '../utils/qr';
import QrCardModal from '../components/QrCardModal';
import BotSettingsPanel from '../components/BotSettingsPanel';
import BroadcastModal from '../components/BroadcastModal';
import WeeklyReminderPanel from '../components/WeeklyReminderPanel';
import RecurringSessionModal from '../components/RecurringSessionModal';

export default function AdminPage() {
  const { user, profile, isAdmin } = useAuth();
  const [tab, setTab] = useState('sessions'); // 'sessions' | 'matches' | 'reminders' | 'bots' | 'roster'

  const [sessions, setSessions] = useState([]);
  const [users, setUsers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [messagingConfig, setMessagingConfig] = useState(DEFAULT_MESSAGING_CONFIG);
  const [broadcastLogs, setBroadcastLogs] = useState([]);

  const [qrModalSessionId, setQrModalSessionId] = useState(null);
  const [rotatingQr, setRotatingQr] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [broadcastModalState, setBroadcastModalState] = useState({
    open: false,
    title: '',
    eventType: 'custom',
    session: null,
    initialMessage: '',
    autoDraft: '',
  });
  const [sendingModalBroadcast, setSendingModalBroadcast] = useState(false);
  const [recurringModalSession, setRecurringModalSession] = useState(null);
  const [savingRecurring, setSavingRecurring] = useState(false);
  const [testingRecurring, setTestingRecurring] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Editable custom message state for Create Session & Create Match forms
  const [sessionCustomMsg, setSessionCustomMsg] = useState('');
  const [sessionMsgEdited, setSessionMsgEdited] = useState(false);
  const [sessionRepeatWeekly, setSessionRepeatWeekly] = useState(false);
  const [sessionRepeatDays, setSessionRepeatDays] = useState([2, 4]); // Default Tue & Thu
  const [sessionRepeatTime, setSessionRepeatTime] = useState('05:00');
  const [matchCustomMsg, setMatchCustomMsg] = useState('');
  const [matchMsgEdited, setMatchMsgEdited] = useState(false);

  // Create Practice / Gym Session form
  const [sessionForm, setSessionForm] = useState({
    title: '',
    type: 'practice',
    date: todayIsoDate(),
    startTime: '06:30',
    endTime: '08:30',
    location: 'Main Kabaddi Mat',
    notes: '',
  });

  // Create Practice Match & Team Builder form
  const [matchForm, setMatchForm] = useState({
    title: 'Practice Match',
    date: todayIsoDate(),
    startTime: '17:00',
    endTime: '19:00',
    location: 'Main Kabaddi Ground',
    matchType: 'external', // 'external' (Our Squad vs Opponent Team Name) | 'internal' (Our Roster Split A vs B)
    opponentName: '',
    opponentNotes: '',
    notes: '',
    teamAName: TEAM_NAME || 'Our Kabaddi Squad',
    teamBName: 'Squad B',
    teamACaptain: '',
    teamBCaptain: '',
    teamAPlaying7: [],
    teamASubs: [],
    teamBPlaying7: [],
    teamBSubs: [],
  });

  // Reminder form
  const [reminderForm, setReminderForm] = useState({
    title: '',
    message: '',
    sessionDate: todayIsoDate(),
    priority: 'normal',
  });

  useEffect(() => {
    const u1 = subscribeSessions(setSessions);
    const u2 = subscribeAllUsers(setUsers);
    const u3 = subscribeAllAttendance(setAttendance);
    const u4 = subscribeReminders(setReminders);
    const u5 = subscribeMessagingConfig(setMessagingConfig);
    const u6 = subscribeBroadcastLogs(setBroadcastLogs);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, []);

  const qrModalSession = useMemo(
    () => sessions.find((s) => s.id === qrModalSessionId) || null,
    [sessions, qrModalSessionId]
  );

  // Live auto-drafts that follow form inputs unless admin edits the message text directly
  const autoSessionDraft = useMemo(
    () => buildEditableBroadcastDraft(sessionForm.type, sessionForm, users, messagingConfig.appUrl),
    [sessionForm, users, messagingConfig.appUrl]
  );

  const autoMatchDraft = useMemo(() => {
    const previewTeams = {
      teamA: {
        name: matchForm.teamAName.trim() || 'Our Squad',
        captainUid: matchForm.teamACaptain || matchForm.teamAPlaying7[0] || '',
        playing7: matchForm.teamAPlaying7,
        substitutes: matchForm.teamASubs,
        score: null,
      },
      teamB: {
        name:
          matchForm.matchType === 'external'
            ? matchForm.opponentName.trim()
            : matchForm.teamBName.trim() || 'Team B',
        captainUid: matchForm.matchType === 'external' ? '' : matchForm.teamBCaptain || matchForm.teamBPlaying7[0] || '',
        playing7: matchForm.matchType === 'external' ? [] : matchForm.teamBPlaying7,
        substitutes: matchForm.matchType === 'external' ? [] : matchForm.teamBSubs,
        score: null,
      },
    };
    return buildEditableBroadcastDraft(
      'match',
      {
        ...matchForm,
        type: 'match',
        teams: previewTeams,
      },
      users,
      messagingConfig.appUrl
    );
  }, [matchForm, users, messagingConfig.appUrl]);

  const effectiveSessionMsg = sessionMsgEdited ? sessionCustomMsg : autoSessionDraft;
  const effectiveMatchMsg = matchMsgEdited ? matchCustomMsg : autoMatchDraft;

  function flash(msg) {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4000);
  }

  async function triggerAutoBroadcast(eventType, data, manual = false, customMessage = '') {
    try {
      const res = await sendTeamBroadcast({
        eventType,
        data,
        users,
        config: messagingConfig,
        firebaseUser: user,
        triggeredByName: profile?.displayName || 'Coach',
        manual,
        customMessage,
      });
      if (res.skipped) return '';
      if (res.ok) {
        const channels = [];
        if (res.results?.telegram?.ok) channels.push('Telegram');
        if (res.results?.whatsapp?.ok) channels.push('WhatsApp');
        return ` Broadcasted to ${channels.join(' & ')}!`;
      }
      return ` (Bot notice: ${res.error || res.results?.telegram?.detail || res.results?.whatsapp?.detail || 'check Bot tab'})`;
    } catch {
      return '';
    }
  }

  function openSessionBroadcastModal(session) {
    const autoDraft = buildEditableBroadcastDraft(
      session.type || 'practice',
      session,
      users,
      messagingConfig.appUrl
    );
    setBroadcastModalState({
      open: true,
      title: `Edit & Broadcast — ${session.title}`,
      eventType: session.type || 'practice',
      session,
      initialMessage: session.customBroadcastMessage || autoDraft,
      autoDraft,
    });
  }

  function openCustomMessageModal() {
    setBroadcastModalState({
      open: true,
      title: 'Send Custom Group Message',
      eventType: 'custom',
      session: null,
      initialMessage: '',
      autoDraft: '',
    });
  }

  async function handleSendModalBroadcast(messageText) {
    setSendingModalBroadcast(true);
    try {
      const targetSession = broadcastModalState.session;
      if (targetSession) {
        await updateSession(targetSession.id, { customBroadcastMessage: messageText.trim() });
      }
      const note = await triggerAutoBroadcast(
        broadcastModalState.eventType,
        targetSession || { title: 'Custom Group Message' },
        true,
        messageText
      );
      setBroadcastModalState((prev) => ({ ...prev, open: false }));
      flash(`Message sent.${note}`);
    } finally {
      setSendingModalBroadcast(false);
    }
  }

  async function handleSaveRecurringJob(payload) {
    if (!recurringModalSession) return;
    setSavingRecurring(true);
    try {
      await updateSession(recurringModalSession.id, { recurringBroadcast: payload });
      const syncRes = await syncSessionWeeklyJob({
        session: recurringModalSession,
        recurringBroadcast: payload,
        messagingConfig,
        users,
        firebaseUser: user,
      });
      setRecurringModalSession(null);
      if (syncRes.ok) {
        flash(
          payload.enabled
            ? `Weekly auto-broadcast saved for "${recurringModalSession.title}" (${formatWeeklyDaysLabel(payload.days)} at ${payload.time})!`
            : `Weekly auto-broadcast paused for "${recurringModalSession.title}".`
        );
      } else {
        flash(`Saved to Firebase (Bot sync note: ${syncRes.error || 'rebuild bot container'}).`);
      }
    } finally {
      setSavingRecurring(false);
    }
  }

  async function handleTestRecurringJob(payload) {
    setTestingRecurring(true);
    try {
      const res = await sendWeeklyScheduleTest({
        weeklyReminder: payload,
        messagingConfig,
        users,
        firebaseUser: user,
      });
      if (res.ok) {
        flash('Weekly session broadcast test sent to your group!');
      } else {
        flash(`Test send notice: ${res.error || res.results?.whatsapp?.detail || res.results?.telegram?.detail}`);
      }
    } finally {
      setTestingRecurring(false);
    }
  }

  async function handleDeleteSessionWithJob(session) {
    await deleteSession(session.id);
    if (session.recurringBroadcast) {
      await syncSessionWeeklyJob({
        session,
        firebaseUser: user,
        remove: true,
      }).catch(() => {});
    }
  }

  async function handleCreateSession(e) {
    e.preventDefault();
    if (!sessionForm.title.trim()) return;
    const finalMsg = effectiveSessionMsg.trim();
    const recurringBroadcast = sessionRepeatWeekly
      ? {
          enabled: true,
          days: sessionRepeatDays,
          time: sessionRepeatTime,
          timezone: messagingConfig?.weeklyReminder?.timezone || 'Asia/Colombo',
          message: sessionMsgEdited
            ? finalMsg
            : buildRecurringSessionDraft(sessionForm, messagingConfig.appUrl),
        }
      : null;

    const created = await createSession(
      {
        ...sessionForm,
        customBroadcastMessage: finalMsg,
        recurringBroadcast,
      },
      profile
    );

    if (recurringBroadcast) {
      await syncSessionWeeklyJob({
        session: created,
        recurringBroadcast,
        messagingConfig,
        users,
        firebaseUser: user,
      }).catch(() => {});
    }

    setSessionForm({
      title: '',
      type: sessionForm.type,
      date: todayIsoDate(),
      startTime: sessionForm.type === 'gym' ? '17:30' : '06:30',
      endTime: sessionForm.type === 'gym' ? '19:00' : '08:30',
      location: sessionForm.type === 'gym' ? 'Team Gym & Weights Room' : 'Main Kabaddi Mat',
      notes: '',
    });
    setSessionCustomMsg('');
    setSessionMsgEdited(false);
    setSessionRepeatWeekly(false);
    setQrModalSessionId(created.id);
    const botNote = await triggerAutoBroadcast(created.type, created, false, finalMsg);
    const repeatNote = recurringBroadcast
      ? ` Weekly auto-send active (${formatWeeklyDaysLabel(recurringBroadcast.days)} at ${recurringBroadcast.time}).`
      : '';
    flash(`Created "${created.title}" with live QR code.${botNote}${repeatNote}`);
  }

  function togglePlayerInList(uid, listKey, maxLen) {
    setMatchForm((prev) => {
      const current = prev[listKey];
      if (current.includes(uid)) {
        return { ...prev, [listKey]: current.filter((id) => id !== uid) };
      }
      if (maxLen && current.length >= maxLen) {
        return prev;
      }
      // Remove player from other squad slots so no one is double-booked
      const cleaned = {
        teamAPlaying7: prev.teamAPlaying7.filter((id) => id !== uid),
        teamASubs: prev.teamASubs.filter((id) => id !== uid),
        teamBPlaying7: prev.teamBPlaying7.filter((id) => id !== uid),
        teamBSubs: prev.teamBSubs.filter((id) => id !== uid),
      };
      cleaned[listKey] = [...cleaned[listKey], uid];
      return { ...prev, ...cleaned };
    });
  }

  async function handleCreateMatch(e) {
    e.preventDefault();
    if (!matchForm.title.trim()) return;

    const teams = {
      teamA: {
        name: matchForm.teamAName.trim() || 'Team A',
        captainUid: matchForm.teamACaptain || matchForm.teamAPlaying7[0] || '',
        playing7: matchForm.teamAPlaying7,
        substitutes: matchForm.teamASubs,
        score: null,
      },
      teamB: {
        name:
          matchForm.matchType === 'external'
            ? matchForm.opponentName.trim() || 'Opponent'
            : matchForm.teamBName.trim() || 'Team B',
        captainUid: matchForm.matchType === 'external' ? '' : matchForm.teamBCaptain || matchForm.teamBPlaying7[0] || '',
        playing7: matchForm.matchType === 'external' ? [] : matchForm.teamBPlaying7,
        substitutes: matchForm.matchType === 'external' ? [] : matchForm.teamBSubs,
        score: null,
      },
    };

    const finalMatchMsg = effectiveMatchMsg.trim();
    const created = await createSession(
      {
        title: matchForm.title,
        type: 'match',
        date: matchForm.date,
        startTime: matchForm.startTime,
        endTime: matchForm.endTime,
        location: matchForm.location,
        notes: matchForm.notes,
        matchType: matchForm.matchType,
        opponentName: matchForm.opponentName.trim(),
        opponentNotes: matchForm.opponentNotes.trim(),
        customBroadcastMessage: finalMatchMsg,
        teams,
      },
      profile
    );

    setMatchForm((prev) => ({
      ...prev,
      title: 'Practice Match',
      opponentName: '',
      opponentNotes: '',
      notes: '',
      teamACaptain: '',
      teamBCaptain: '',
      teamAPlaying7: [],
      teamASubs: [],
      teamBPlaying7: [],
      teamBSubs: [],
    }));
    setMatchCustomMsg('');
    setMatchMsgEdited(false);
    setTab('sessions');
    setQrModalSessionId(created.id);
    const botNote = await triggerAutoBroadcast('match', created, false, finalMatchMsg);
    flash(`Practice match "${created.title}" published!${botNote}`);
  }

  async function handleRotateQr() {
    if (!qrModalSession) return;
    setRotatingQr(true);
    try {
      await rotateSessionQrToken(qrModalSession.id);
    } finally {
      setRotatingQr(false);
    }
  }

  async function handlePostReminder(e) {
    e.preventDefault();
    if (!reminderForm.title.trim() || !reminderForm.message.trim()) return;
    const snapshot = { ...reminderForm, createdByName: profile?.displayName || 'Coach' };
    await createReminder(reminderForm, profile);
    setReminderForm({ title: '', message: '', sessionDate: todayIsoDate(), priority: 'normal' });
    const botNote = await triggerAutoBroadcast('reminder', snapshot, false);
    flash(`Team reminder posted to every player dashboard.${botNote}`);
  }

  async function handleScoreChange(session, side, value) {
    const score = value === '' ? null : Number(value);
    const updatedTeams = {
      ...session.teams,
      [side]: {
        ...(session.teams?.[side] || {}),
        score,
      },
    };
    await updateSession(session.id, { teams: updatedTeams });
  }

  function exportAttendanceCsv() {
    const headers = ['Date', 'Session', 'Type', 'Player', 'Position', 'Jersey', 'Method', 'GymFocus', 'DurationMin', 'CheckedInAt'];
    const rows = attendance.map((a) => [
      a.sessionDate || '',
      `"${(a.sessionTitle || '').replace(/"/g, '""')}"`,
      a.sessionType || '',
      `"${(a.playerName || '').replace(/"/g, '""')}"`,
      a.position || '',
      a.jerseyNumber || '',
      a.method || '',
      `"${(a.gymFocus || '').replace(/"/g, '""')}"`,
      a.gymDurationMin || '',
      a.checkedInAt || '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kabaddi-attendance-${todayIsoDate()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Coach & Admin Command Hub</h1>
          <p className="page-subtitle">
            Create practice & gym QR sessions, build practice match Playing 7 squads, send reminders, and export reports.
          </p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-emerald btn-sm" onClick={openCustomMessageModal}>
            <Edit3 size={15} /> Custom Group Message
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportAttendanceCsv}>
            <Download size={15} /> Export Attendance CSV
          </button>
        </div>
      </div>

      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="tabs">
        <button type="button" className={`tab${tab === 'sessions' ? ' active' : ''}`} onClick={() => setTab('sessions')}>
          <QrCode size={15} /> Sessions & QR
        </button>
        <button type="button" className={`tab${tab === 'matches' ? ' active' : ''}`} onClick={() => setTab('matches')}>
          <Trophy size={15} /> Match & Team Builder
        </button>
        <button type="button" className={`tab${tab === 'reminders' ? ' active' : ''}`} onClick={() => setTab('reminders')}>
          <Bell size={15} /> Practice Reminders
        </button>
        <button type="button" className={`tab${tab === 'bots' ? ' active' : ''}`} onClick={() => setTab('bots')}>
          <Send size={15} /> WhatsApp / Telegram Bot
        </button>
        <button type="button" className={`tab${tab === 'roster' ? ' active' : ''}`} onClick={() => setTab('roster')}>
          <Users size={15} /> Roster & Roles ({users.length})
        </button>
      </div>

      {/* TAB 1: SESSIONS & LIVE QR */}
      {tab === 'sessions' && (
        <div className="list-stack" style={{ gap: 18 }}>
          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <Plus size={18} color="#f97316" /> Schedule Practice or Gym Session (Auto-Generates QR)
            </h2>
            <form onSubmit={handleCreateSession} className="form-grid">
              <div className="form-grid cols-2">
                <div className="field">
                  <label>Session Type</label>
                  <select
                    className="select"
                    value={sessionForm.type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setSessionForm({
                        ...sessionForm,
                        type: nextType,
                        location: nextType === 'gym' ? 'Team Gym & Weights Room' : 'Main Kabaddi Mat',
                      });
                    }}
                  >
                    <option value="practice">Mat / Court Practice</option>
                    <option value="gym">Gym & Conditioning</option>
                    <option value="match">Quick Practice Match (without lineup)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Session Title</label>
                  <input
                    className="input"
                    required
                    placeholder={sessionForm.type === 'gym' ? 'e.g. Evening Strength & Explosiveness' : 'e.g. Morning Raid & Chain Defense'}
                    value={sessionForm.title}
                    onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid cols-3">
                <div className="field">
                  <label>Date</label>
                  <input
                    className="input"
                    type="date"
                    required
                    value={sessionForm.date}
                    onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Start Time</label>
                  <input
                    className="input"
                    type="time"
                    value={sessionForm.startTime}
                    onChange={(e) => setSessionForm({ ...sessionForm, startTime: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>End Time</label>
                  <input
                    className="input"
                    type="time"
                    value={sessionForm.endTime}
                    onChange={(e) => setSessionForm({ ...sessionForm, endTime: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid cols-2">
                <div className="field">
                  <label>Venue / Location</label>
                  <input
                    className="input"
                    value={sessionForm.location}
                    onChange={(e) => setSessionForm({ ...sessionForm, location: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Notes / Drill Plan (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. Bring knee pads & water bottle"
                    value={sessionForm.notes}
                    onChange={(e) => setSessionForm({ ...sessionForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label>
                    Group Broadcast Message (Edit freely or replace completely)
                    {sessionMsgEdited && (
                      <span className="badge badge-orange" style={{ marginLeft: 8 }}>
                        Custom Edited
                      </span>
                    )}
                  </label>
                  <div className="row-actions">
                    {sessionMsgEdited && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setSessionMsgEdited(false);
                          setSessionCustomMsg('');
                        }}
                      >
                        <RefreshCw size={13} /> Reset Draft
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setSessionMsgEdited(true);
                        setSessionCustomMsg('');
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130, lineHeight: 1.5 }}
                  value={effectiveSessionMsg}
                  onChange={(e) => {
                    setSessionMsgEdited(true);
                    setSessionCustomMsg(e.target.value);
                  }}
                />
              </div>

              <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontSize: 13.5 }}>
                  <input
                    type="checkbox"
                    checked={sessionRepeatWeekly}
                    onChange={(e) => setSessionRepeatWeekly(e.target.checked)}
                  />
                  <strong>Auto-broadcast this session every week (e.g. Tuesday &amp; Thursday)</strong>
                </label>

                {sessionRepeatWeekly && (
                  <div className="form-grid cols-2">
                    <div className="field">
                      <label>Repeat Days</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {[
                          { id: 0, short: 'Sun' },
                          { id: 1, short: 'Mon' },
                          { id: 2, short: 'Tue' },
                          { id: 3, short: 'Wed' },
                          { id: 4, short: 'Thu' },
                          { id: 5, short: 'Fri' },
                          { id: 6, short: 'Sat' },
                        ].map((d) => {
                          const active = sessionRepeatDays.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() =>
                                setSessionRepeatDays((prev) =>
                                  prev.includes(d.id)
                                    ? prev.filter((x) => x !== d.id)
                                    : [...prev, d.id].sort((a, b) => a - b)
                                )
                              }
                            >
                              {d.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="field">
                      <label>Auto-Broadcast Time (Asia/Colombo)</label>
                      <input
                        className="input"
                        type="time"
                        value={sessionRepeatTime}
                        onChange={(e) => setSessionRepeatTime(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <button type="submit" className="btn btn-primary">
                  <QrCode size={16} /> Create Session & Show QR
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <Calendar size={18} color="#3b82f6" /> All Scheduled Sessions ({sessions.length})
            </h2>
            {sessions.length === 0 ? (
              <div className="empty-state">No sessions yet. Create your first practice or gym session above!</div>
            ) : (
              <div className="list-stack">
                {sessions.map((s) => {
                  const meta = SESSION_TYPES[s.type] || SESSION_TYPES.practice;
                  const attendees = attendance.filter((a) => a.sessionId === s.id);
                  const isOpen = expandedSessionId === s.id;

                  return (
                    <div key={s.id} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 4 }}>
                            <span className={`badge ${meta.badgeClass}`}>{meta.shortLabel}</span>
                            <span className={`badge ${s.qrActive ? 'badge-emerald' : 'badge-muted'}`}>
                              {s.qrActive ? 'QR Active' : 'QR Closed'}
                            </span>
                            <span className="badge badge-blue">{attendees.length} Present</span>
                            {s.recurringBroadcast?.enabled && (
                              <span className="badge badge-purple">
                                <BellRing size={12} /> Weekly Auto: {formatWeeklyDaysLabel(s.recurringBroadcast.days)} ·{' '}
                                {s.recurringBroadcast.time}
                              </span>
                            )}
                            <span className="mono" style={{ fontSize: 12, color: '#fb923c' }}>
                              Code: {s.qrToken}
                            </span>
                          </div>
                          <strong style={{ fontSize: 15 }}>{s.title}</strong>
                          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                            {formatDateTime(s.date, s.startTime)} · {s.location}
                          </div>
                        </div>

                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setQrModalSessionId(s.id)}
                          >
                            <QrCode size={14} /> Show QR
                          </button>
                          <button
                            type="button"
                            className="btn btn-emerald btn-sm"
                            onClick={() => openSessionBroadcastModal(s)}
                          >
                            <Send size={14} /> Edit & Broadcast
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${s.recurringBroadcast?.enabled ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setRecurringModalSession(s)}
                          >
                            <BellRing size={14} /> Weekly Auto
                          </button>
                          <a
                            href={buildWhatsAppDirectShareUrl(s, users)}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                            title="Open pre-filled message directly in WhatsApp"
                          >
                            <ExternalLink size={14} /> WhatsApp
                          </a>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => updateSession(s.id, { qrActive: !s.qrActive })}
                          >
                            {s.qrActive ? 'Close QR' : 'Reopen QR'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setExpandedSessionId(isOpen ? null : s.id)}
                          >
                            <UserCheck size={14} /> Attendance ({attendees.length})
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteSessionWithJob(s)}
                            aria-label="Delete session"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {s.type === 'match' && s.teams && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Match Score:</span>
                          <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {s.teams.teamA?.name || 'Team A'}
                            <input
                              className="input"
                              type="number"
                              style={{ width: 72, padding: '5px 8px' }}
                              defaultValue={s.teams.teamA?.score ?? ''}
                              onBlur={(e) => handleScoreChange(s, 'teamA', e.target.value)}
                            />
                          </label>
                          <span>vs</span>
                          <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {s.matchType === 'external' ? s.opponentName || 'Opponent' : s.teams.teamB?.name || 'Team B'}
                            <input
                              className="input"
                              type="number"
                              style={{ width: 72, padding: '5px 8px' }}
                              defaultValue={s.teams.teamB?.score ?? ''}
                              onBlur={(e) => handleScoreChange(s, 'teamB', e.target.value)}
                            />
                          </label>
                        </div>
                      )}

                      {isOpen && (
                        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                            Manual Attendance Toggle (Tap player to mark/unmark present)
                          </div>
                          <div className="roster-picker">
                            {users.map((p) => {
                              const rec = attendees.find((a) => a.userId === p.uid);
                              return (
                                <button
                                  key={p.uid}
                                  type="button"
                                  className={`player-toggle${rec ? ' selected' : ''}`}
                                  onClick={async () => {
                                    if (rec) {
                                      await removeAttendance(rec.id);
                                    } else {
                                      await markAttendance({
                                        session: s,
                                        player: p,
                                        method: 'manual',
                                        markedByUid: user.uid,
                                      });
                                    }
                                  }}
                                >
                                  <div>
                                    <div style={{ fontWeight: 600 }}>{p.displayName}</div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                      {p.position} {rec?.gymFocus ? `· ${rec.gymFocus}` : ''}
                                    </div>
                                  </div>
                                  <span className={`badge ${rec ? 'badge-emerald' : 'badge-muted'}`}>
                                    {rec ? 'Present' : 'Mark'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {/* TAB 2: PRACTICE MATCH & TEAM BUILDER */}
      {tab === 'matches' && (
        <section className="card">
          <h2 className="section-title" style={{ marginBottom: 14 }}>
            <Trophy size={18} color="#3b82f6" /> Create Practice Match & Pick Playing 7 Squads
          </h2>
          <form onSubmit={handleCreateMatch} className="form-grid">
            <div className="form-grid cols-2">
              <div className="field">
                <label>Match Title</label>
                <input
                  className="input"
                  required
                  placeholder="e.g. Sunday Practice Match vs City Warriors"
                  value={matchForm.title}
                  onChange={(e) => setMatchForm({ ...matchForm, title: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Match Format</label>
                <select
                  className="select"
                  value={matchForm.matchType}
                  onChange={(e) => setMatchForm({ ...matchForm, matchType: e.target.value })}
                >
                  <option value="external">Vs Opponent Team (Pick Our Squad Only)</option>
                  <option value="internal">Internal Scrimmage (Split Our Roster: Team A vs Team B)</option>
                </select>
              </div>
            </div>

            <div className="form-grid cols-3">
              <div className="field">
                <label>Match Date</label>
                <input
                  className="input"
                  type="date"
                  required
                  value={matchForm.date}
                  onChange={(e) => setMatchForm({ ...matchForm, date: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Start Time</label>
                <input
                  className="input"
                  type="time"
                  value={matchForm.startTime}
                  onChange={(e) => setMatchForm({ ...matchForm, startTime: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Venue</label>
                <input
                  className="input"
                  value={matchForm.location}
                  onChange={(e) => setMatchForm({ ...matchForm, location: e.target.value })}
                />
              </div>
            </div>

            <div className="grid-2">
              {/* Our Squad / Team A Builder */}
              <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="form-grid cols-2">
                  <div className="field">
                    <label>{matchForm.matchType === 'external' ? 'Our Team Name' : 'Team A Name'}</label>
                    <input
                      className="input"
                      value={matchForm.teamAName}
                      onChange={(e) => setMatchForm({ ...matchForm, teamAName: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>{matchForm.matchType === 'external' ? 'Our Captain' : 'Team A Captain'}</label>
                    <select
                      className="select"
                      value={matchForm.teamACaptain}
                      onChange={(e) => setMatchForm({ ...matchForm, teamACaptain: e.target.value })}
                    >
                      <option value="">Auto (1st selected)</option>
                      {matchForm.teamAPlaying7.map((uid) => {
                        const pl = users.find((u) => u.uid === uid);
                        return pl ? (
                          <option key={uid} value={uid}>
                            {pl.displayName}
                          </option>
                        ) : null;
                      })}
                    </select>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#fb923c' }}>
                  Select {matchForm.matchType === 'external' ? 'Our ' : ''}Playing 7 ({matchForm.teamAPlaying7.length}/7)
                </div>
                <div className="roster-picker">
                  {users.map((p) => {
                    const in7 = matchForm.teamAPlaying7.includes(p.uid);
                    return (
                      <button
                        key={p.uid}
                        type="button"
                        className={`player-toggle${in7 ? ' selected' : ''}`}
                        onClick={() => togglePlayerInList(p.uid, 'teamAPlaying7', 7)}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.displayName}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {p.position} {p.weightKg ? `· ${p.weightKg}kg` : ''}
                          </div>
                        </div>
                        {in7 && <span className="badge badge-orange">P7</span>}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#60a5fa' }}>
                  {matchForm.matchType === 'external' ? 'Our Substitutes' : 'Team A Substitutes'} ({matchForm.teamASubs.length})
                </div>
                <div className="roster-picker" style={{ maxHeight: 140 }}>
                  {users.map((p) => {
                    const isSub = matchForm.teamASubs.includes(p.uid);
                    return (
                      <button
                        key={p.uid}
                        type="button"
                        className={`player-toggle${isSub ? ' selected-sub' : ''}`}
                        onClick={() => togglePlayerInList(p.uid, 'teamASubs', 5)}
                      >
                        <span>{p.displayName}</span>
                        {isSub && <span className="badge badge-blue">Sub</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opponent Team (Name Only) OR Internal Team B */}
              <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {matchForm.matchType === 'external' ? (
                  <>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#60a5fa' }}>
                      Opponent Team Details (Team Name Only)
                    </div>
                    <div className="field">
                      <label>Opponent Team / Club Name</label>
                      <input
                        className="input"
                        required
                        placeholder="e.g. City Warriors Kabaddi Club"
                        value={matchForm.opponentName}
                        onChange={(e) => setMatchForm({ ...matchForm, opponentName: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Opponent Notes (optional)</label>
                      <textarea
                        className="textarea"
                        placeholder="e.g. Strong right corner defense, wears blue jerseys..."
                        value={matchForm.opponentNotes}
                        onChange={(e) => setMatchForm({ ...matchForm, opponentNotes: e.target.value })}
                      />
                    </div>
                    <div className="alert alert-info" style={{ fontSize: 12.5 }}>
                      Only our own Playing 7 and Substitutes are selected on the left. Opponent player squads are not
                      required.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="form-grid cols-2">
                      <div className="field">
                        <label>Team B Name</label>
                        <input
                          className="input"
                          value={matchForm.teamBName}
                          onChange={(e) => setMatchForm({ ...matchForm, teamBName: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label>Team B Captain</label>
                        <select
                          className="select"
                          value={matchForm.teamBCaptain}
                          onChange={(e) => setMatchForm({ ...matchForm, teamBCaptain: e.target.value })}
                        >
                          <option value="">Auto (1st selected)</option>
                          {matchForm.teamBPlaying7.map((uid) => {
                            const pl = users.find((u) => u.uid === uid);
                            return pl ? (
                              <option key={uid} value={uid}>
                                {pl.displayName}
                              </option>
                            ) : null;
                          })}
                        </select>
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#34d399' }}>
                      Select Playing 7 ({matchForm.teamBPlaying7.length}/7)
                    </div>
                    <div className="roster-picker">
                      {users.map((p) => {
                        const in7 = matchForm.teamBPlaying7.includes(p.uid);
                        return (
                          <button
                            key={p.uid}
                            type="button"
                            className={`player-toggle${in7 ? ' selected' : ''}`}
                            onClick={() => togglePlayerInList(p.uid, 'teamBPlaying7', 7)}
                          >
                            <div>
                              <div style={{ fontWeight: 600 }}>{p.displayName}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {p.position} {p.weightKg ? `· ${p.weightKg}kg` : ''}
                              </div>
                            </div>
                            {in7 && <span className="badge badge-emerald">P7</span>}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#60a5fa' }}>
                      Team B Substitutes ({matchForm.teamBSubs.length})
                    </div>
                    <div className="roster-picker" style={{ maxHeight: 140 }}>
                      {users.map((p) => {
                        const isSub = matchForm.teamBSubs.includes(p.uid);
                        return (
                          <button
                            key={p.uid}
                            type="button"
                            className={`player-toggle${isSub ? ' selected-sub' : ''}`}
                            onClick={() => togglePlayerInList(p.uid, 'teamBSubs', 5)}
                          >
                            <span>{p.displayName}</span>
                            {isSub && <span className="badge badge-blue">Sub</span>}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="field">
              <label>Match Instructions / Kit Notes</label>
              <input
                className="input"
                placeholder="e.g. Wear match jerseys, 20-5-20 min halves, warm-up starts 20 min early"
                value={matchForm.notes}
                onChange={(e) => setMatchForm({ ...matchForm, notes: e.target.value })}
              />
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <label>
                  WhatsApp / Telegram Match Message (Edit any line or write your own message)
                  {matchMsgEdited && (
                    <span className="badge badge-orange" style={{ marginLeft: 8 }}>
                      Custom Edited
                    </span>
                  )}
                </label>
                <div className="row-actions">
                  {matchMsgEdited && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setMatchMsgEdited(false);
                        setMatchCustomMsg('');
                      }}
                    >
                      <RefreshCw size={13} /> Reset Draft
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setMatchMsgEdited(true);
                      setMatchCustomMsg('');
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <textarea
                className="textarea"
                style={{ minHeight: 170, lineHeight: 1.55 }}
                value={effectiveMatchMsg}
                onChange={(e) => {
                  setMatchMsgEdited(true);
                  setMatchCustomMsg(e.target.value);
                }}
              />
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                <Trophy size={16} /> Publish Practice Match, Teams & QR
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: PRACTICE REMINDERS */}
      {tab === 'reminders' && (
        <div className="list-stack" style={{ gap: 18 }}>
          <WeeklyReminderPanel
            user={user}
            users={users}
            messagingConfig={messagingConfig}
          />

          <div className="grid-2">
          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <Bell size={18} color="#f59e0b" /> Post Practice / Match Reminder
            </h2>
            <form onSubmit={handlePostReminder} className="form-grid">
              <div className="field">
                <label>Reminder Headline</label>
                <input
                  className="input"
                  required
                  placeholder="e.g. Sunday 6:00 AM Mandatory Fitness & Mat Practice"
                  value={reminderForm.title}
                  onChange={(e) => setReminderForm({ ...reminderForm, title: e.target.value })}
                />
              </div>
              <div className="form-grid cols-2">
                <div className="field">
                  <label>Target Date</label>
                  <input
                    className="input"
                    type="date"
                    value={reminderForm.sessionDate}
                    onChange={(e) => setReminderForm({ ...reminderForm, sessionDate: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Priority</label>
                  <select
                    className="select"
                    value={reminderForm.priority}
                    onChange={(e) => setReminderForm({ ...reminderForm, priority: e.target.value })}
                  >
                    <option value="normal">Normal Notice</option>
                    <option value="urgent">Important / Mandatory</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Details</label>
                <textarea
                  className="textarea"
                  required
                  placeholder="Include reporting time, venue, gym gear or match kit instructions..."
                  value={reminderForm.message}
                  onChange={(e) => setReminderForm({ ...reminderForm, message: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Publish Team Reminder
              </button>
            </form>
          </section>

          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>Active Reminders ({reminders.length})</h2>
            {reminders.length === 0 ? (
              <div className="empty-state">No reminders posted yet.</div>
            ) : (
              <div className="list-stack">
                {reminders.map((r) => (
                  <div key={r.id} className="list-row">
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong>{r.title}</strong>
                        {r.priority === 'urgent' && <span className="badge badge-red">Important</span>}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-soft)', marginTop: 3 }}>{r.message}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>{r.sessionDate}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => deleteReminder(r.id)}
                      aria-label="Delete reminder"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {/* TAB 4: WHATSAPP / TELEGRAM BOT */}
      {tab === 'bots' && (
        <BotSettingsPanel
          user={user}
          profile={profile}
          users={users}
          messagingConfig={messagingConfig}
          broadcastLogs={broadcastLogs}
        />
      )}

      {/* TAB 5: ROSTER & ROLES */}
      {tab === 'roster' && (
        <section className="card">
          <h2 className="section-title" style={{ marginBottom: 14 }}>
            <Shield size={18} color="#10b981" /> Squad Roster, BMI & Attendance Overview
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Position</th>
                  <th>Weight / BMI</th>
                  <th>Attendance</th>
                  <th>Gym</th>
                  <th>Code</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((p) => {
                  const st = computeAttendanceStats(sessions, attendance, p.uid);
                  return (
                    <tr key={p.uid}>
                      <td>
                        <strong>{p.displayName}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {p.jerseyNumber ? `#${p.jerseyNumber} · ` : ''}
                          {p.email}
                        </div>
                      </td>
                      <td>{p.position || '—'}</td>
                      <td>
                        {p.weightKg ? `${p.weightKg}kg` : '—'} / <strong>{p.bmi ?? '—'}</strong>
                      </td>
                      <td>
                        <span className="badge badge-orange">
                          {st.ratePct}% ({st.totalAttended})
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-emerald">{st.gymAttended}</span>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {p.playerCode || '—'}
                      </td>
                      <td>
                        {isAdmin && p.uid !== user.uid ? (
                          <select
                            className="select"
                            style={{ padding: '5px 8px', fontSize: 12.5, width: 'auto' }}
                            value={p.role || 'player'}
                            onChange={(e) => updateUserProfile(p.uid, { role: e.target.value })}
                          >
                            <option value="player">Player</option>
                            <option value="coach">Coach</option>
                            <option value="admin">Admin</option>
                          </select>
                        ) : (
                          <span className="badge badge-blue">{(p.role || 'player').toUpperCase()}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <QrCardModal
        open={Boolean(qrModalSession)}
        onClose={() => setQrModalSessionId(null)}
        title={qrModalSession ? `${qrModalSession.title}` : ''}
        subtitle={
          qrModalSession
            ? `${SESSION_TYPES[qrModalSession.type]?.label} · ${formatDateTime(qrModalSession.date, qrModalSession.startTime)}`
            : ''
        }
        qrValue={qrModalSession ? encodeSessionQr(qrModalSession) : ''}
        codeLabel="Session Check-In Code"
        codeValue={qrModalSession?.qrToken}
        onRotateToken={handleRotateQr}
        rotating={rotatingQr}
      />

      <BroadcastModal
        open={broadcastModalState.open}
        onClose={() => setBroadcastModalState((prev) => ({ ...prev, open: false }))}
        title={broadcastModalState.title}
        initialMessage={broadcastModalState.initialMessage}
        autoDraft={broadcastModalState.autoDraft}
        sending={sendingModalBroadcast}
        onSend={handleSendModalBroadcast}
      />

      <RecurringSessionModal
        open={Boolean(recurringModalSession)}
        onClose={() => setRecurringModalSession(null)}
        session={recurringModalSession}
        appUrl={messagingConfig.appUrl}
        saving={savingRecurring}
        testing={testingRecurring}
        onSave={handleSaveRecurringJob}
        onTestNow={handleTestRecurringJob}
      />
    </>
  );
}
