import { TEAM_NAME } from '../firebase';
import { addBroadcastLog, DEFAULT_MESSAGING_CONFIG } from './db';
import { formatTime12h } from '../utils/metrics';

function isLocalhostUrl(url) {
  if (!url) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(String(url).trim());
}

function formatDateReadable(dateStr, startTime, endTime) {
  if (!dateStr) return 'TBD';
  try {
    const dt = new Date(`${dateStr}T${startTime || '06:00'}:00`);
    const datePart = dt.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const startPart = startTime ? formatTime12h(startTime) : '';
    const endPart = endTime ? formatTime12h(endTime) : '';
    if (startPart && endPart) return `${datePart} · ${startPart} – ${endPart}`;
    if (startPart) return `${datePart} · ${startPart}`;
    return datePart;
  } catch {
    return `${dateStr} ${startTime || ''}`.trim();
  }
}

export async function checkBotServiceHealth() {
  try {
    const res = await fetch('/api/broadcast/health');
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return await res.json();
  } catch {
    return {
      ok: false,
      error: 'Bot relay service unreachable (start via docker compose up --build web).',
    };
  }
}

export function resolveMatchDataForBroadcast(session, users = []) {
  const userMap = {};
  for (const u of users) userMap[u.uid] = u;

  const mapPlayer = (uid, captainUid) => {
    const p = userMap[uid];
    if (!p) return null;
    return {
      uid: p.uid,
      name: p.displayName || 'Player',
      position: p.position || '',
      jerseyNumber: p.jerseyNumber || '',
      isCaptain: Boolean(captainUid && captainUid === uid),
    };
  };

  let teams = null;
  if (session.teams) {
    teams = {
      teamA: session.teams.teamA
        ? {
            name: session.teams.teamA.name || 'Our Squad',
            score: session.teams.teamA.score ?? null,
            playing7: (session.teams.teamA.playing7 || [])
              .map((uid) => mapPlayer(uid, session.teams.teamA.captainUid))
              .filter(Boolean),
            substitutes: (session.teams.teamA.substitutes || [])
              .map((uid) => mapPlayer(uid, null))
              .filter(Boolean),
          }
        : null,
      teamB: session.teams.teamB
        ? {
            name: session.teams.teamB.name || 'Team B',
            score: session.teams.teamB.score ?? null,
            playing7: (session.teams.teamB.playing7 || [])
              .map((uid) => mapPlayer(uid, session.teams.teamB.captainUid))
              .filter(Boolean),
            substitutes: (session.teams.teamB.substitutes || [])
              .map((uid) => mapPlayer(uid, null))
              .filter(Boolean),
          }
        : null,
    };
  }

  return {
    id: session.id,
    title: session.title,
    type: session.type,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    location: session.location,
    notes: session.notes,
    matchType: session.matchType,
    opponentName: session.opponentName,
    opponentNotes: session.opponentNotes,
    teams,
  };
}

function formatSquadDraftLines(team, label) {
  if (!team) return [];
  const playing7 = Array.isArray(team.playing7) ? team.playing7 : [];
  const subs = Array.isArray(team.substitutes) ? team.substitutes : [];
  const hasScore = team.score !== null && team.score !== undefined && team.score !== '';

  if (playing7.length === 0 && subs.length === 0 && !hasScore) return [];

  const scoreStr = hasScore ? ` (Score: ${team.score})` : '';
  const lines = ['', `*${label}: ${team.name || label}*${scoreStr}`];

  if (playing7.length > 0) {
    lines.push('_Playing 7:_');
    playing7.forEach((p, idx) => {
      const jersey = p.jerseyNumber ? `#${p.jerseyNumber} ` : '';
      const pos = p.position ? ` (${p.position})` : '';
      const cap = p.isCaptain ? ' [C]' : '';
      lines.push(`  ${idx + 1}. ${jersey}${p.name}${cap}${pos}`);
    });
  }

  if (subs.length > 0) {
    const subNames = subs
      .map((p) => (p.jerseyNumber ? `#${p.jerseyNumber} ${p.name}` : p.name))
      .join(', ');
    lines.push(`_Substitutes:_ ${subNames}`);
  }

  return lines;
}

/**
 * Generates an editable plain-text draft (WhatsApp/Telegram style) for any session, match, or reminder.
 * Admins can modify or completely replace this text before sending.
 */
export function buildEditableBroadcastDraft(eventType, rawData = {}, users = [], appUrl = '') {
  const data =
    eventType === 'match' || eventType === 'practice' || eventType === 'gym'
      ? resolveMatchDataForBroadcast(rawData, users)
      : rawData;

  const lines = [];

  if (eventType === 'reminder') {
    const icon = data.priority === 'urgent' ? '🚨' : '📢';
    const tag = data.priority === 'urgent' ? 'IMPORTANT REMINDER' : 'TEAM ANNOUNCEMENT';
    lines.push(`${icon} *${tag}*`);
    if (data.title) lines.push(`*${data.title}*`);
    if (data.sessionDate) lines.push(`📅 Date: ${data.sessionDate}`);
    if (data.message) lines.push('', data.message);
  } else if (eventType === 'gym') {
    lines.push('🏋️ *GYM & CONDITIONING*');
    if (data.title) lines.push(`*${data.title}*`);
    lines.push(`📅 ${formatDateReadable(data.date, data.startTime, data.endTime)}`);
    lines.push(`📍 Venue: ${data.location || 'Team Gym'}`);
    if (data.notes) lines.push('', data.notes);
    lines.push('', 'Select your workout focus in the app and scan the Gym QR code upon arrival!');
  } else if (eventType === 'match') {
    lines.push('🏆 *PRACTICE MATCH*');
    if (data.title) lines.push(`*${data.title}*`);
    lines.push(`📅 ${formatDateReadable(data.date, data.startTime, data.endTime)}`);
    lines.push(`📍 Venue: ${data.location || 'Main Kabaddi Ground'}`);

    if (data.matchType === 'external') {
      const oppName = (data.opponentName || data.teams?.teamB?.name || '').trim();
      if (oppName) {
        const oppScore =
          data.teams?.teamB?.score !== null &&
          data.teams?.teamB?.score !== undefined &&
          data.teams?.teamB?.score !== ''
            ? ` (Score: ${data.teams.teamB.score})`
            : '';
        lines.push(`🆚 ${oppName}${oppScore}`);
      }
      if (data.opponentNotes) lines.push(data.opponentNotes);
      lines.push(...formatSquadDraftLines(data.teams?.teamA, 'Our Squad'));
    } else if (data.teams) {
      lines.push(...formatSquadDraftLines(data.teams.teamA, 'Team A'));
      lines.push(...formatSquadDraftLines(data.teams.teamB, 'Team B'));
    }

    if (data.notes) lines.push('', data.notes);
    lines.push('', 'Arrive 20 min early for warm-up and scan the Match QR for attendance!');
  } else {
    lines.push('🔥 *MAT PRACTICE*');
    if (data.title) lines.push(`*${data.title}*`);
    lines.push(`📅 ${formatDateReadable(data.date, data.startTime, data.endTime)}`);
    lines.push(`📍 Venue: ${data.location || 'Main Kabaddi Mat'}`);
    if (data.notes) lines.push('', data.notes);
    lines.push('', 'Arrive on time and scan the Coach QR code to mark attendance!');
  }

  if (appUrl && !isLocalhostUrl(appUrl)) {
    lines.push('', `🔗 ${appUrl}`);
  }

  return lines.join('\n');
}

export function shouldAutoBroadcast(eventType, config) {
  const cfg = { ...DEFAULT_MESSAGING_CONFIG, ...(config || {}) };
  if (!cfg.telegramEnabled && !cfg.whatsappEnabled) return false;
  if (eventType === 'practice') return Boolean(cfg.autoBroadcastPractice);
  if (eventType === 'gym') return Boolean(cfg.autoBroadcastGym);
  if (eventType === 'match') return Boolean(cfg.autoBroadcastMatch);
  if (eventType === 'reminder') return Boolean(cfg.autoBroadcastReminder);
  return false;
}

export async function sendTeamBroadcast({
  eventType,
  data,
  users = [],
  config,
  firebaseUser,
  triggeredByName = 'Coach',
  manual = false,
  customMessage = '',
}) {
  const cfg = { ...DEFAULT_MESSAGING_CONFIG, ...(config || {}) };

  if (!manual && !shouldAutoBroadcast(eventType, cfg)) {
    return { skipped: true, reason: 'Auto-broadcast disabled for this event or no bot channel enabled.' };
  }

  if (!cfg.telegramEnabled && !cfg.whatsappEnabled) {
    return { ok: false, error: 'Enable Telegram and/or WhatsApp in the Bot Integration tab first.' };
  }

  if (!firebaseUser) {
    return { ok: false, error: 'You must be signed in as Coach or Admin to broadcast.' };
  }

  const manualPhones = (cfg.whatsappRecipientsText || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const rosterPhones = cfg.includeRosterPhones
    ? users.map((u) => (u.phone || '').trim()).filter(Boolean)
    : [];

  const whatsappRecipients = [...new Set([...manualPhones, ...rosterPhones])];

  const payloadData =
    eventType === 'match' || eventType === 'practice' || eventType === 'gym'
      ? resolveMatchDataForBroadcast(data, users)
      : data;

  const idToken = await firebaseUser.getIdToken();
  // Only include explicit public appUrl configured by admin (never localhost)
  const configuredUrl = (cfg.appUrl || '').trim();
  const appUrl = !isLocalhostUrl(configuredUrl) ? configuredUrl : '';

  const res = await fetch('/api/broadcast/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      eventType,
      teamName: TEAM_NAME,
      appUrl,
      data: payloadData,
      customMessage: String(customMessage || '').trim(),
      channelConfig: {
        telegramEnabled: Boolean(cfg.telegramEnabled),
        telegramBotToken: cfg.telegramBotToken || '',
        telegramChatId: cfg.telegramChatId || '',
        telegramThreadId: cfg.telegramThreadId || '',
        whatsappEnabled: Boolean(cfg.whatsappEnabled),
        whatsappMode: cfg.whatsappMode || 'webhook',
        whatsappWebhookUrl: cfg.whatsappWebhookUrl || '',
        whatsappWebhookFormat: cfg.whatsappWebhookFormat || 'generic',
        whatsappWebhookToken: cfg.whatsappWebhookToken || '',
        whatsappGroupId: cfg.whatsappGroupId || '',
        whatsappCloudToken: cfg.whatsappCloudToken || '',
        whatsappPhoneNumberId: cfg.whatsappPhoneNumberId || '',
        whatsappRecipients,
      },
    }),
  });

  const result = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));

  try {
    await addBroadcastLog({
      eventType,
      title: data?.title || (eventType === 'custom' ? 'Custom Group Message' : eventType === 'test' ? 'Test Connection' : 'Team Broadcast'),
      ok: Boolean(result.ok),
      telegramStatus: result.results?.telegram?.detail || result.error || 'Skipped',
      telegramOk: Boolean(result.results?.telegram?.ok),
      whatsappStatus: result.results?.whatsapp?.detail || result.error || 'Skipped',
      whatsappOk: Boolean(result.results?.whatsapp?.ok),
      triggeredByName,
      manual,
    });
  } catch {
    // Non-fatal if audit log write fails
  }

  return result;
}

export function buildChannelPayload(config, users = []) {
  const cfg = { ...DEFAULT_MESSAGING_CONFIG, ...(config || {}) };
  const manualPhones = (cfg.whatsappRecipientsText || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const rosterPhones = cfg.includeRosterPhones
    ? users.map((u) => (u.phone || '').trim()).filter(Boolean)
    : [];
  const whatsappRecipients = [...new Set([...manualPhones, ...rosterPhones])];

  return {
    telegramEnabled: Boolean(cfg.telegramEnabled),
    telegramBotToken: cfg.telegramBotToken || '',
    telegramChatId: cfg.telegramChatId || '',
    telegramThreadId: cfg.telegramThreadId || '',
    whatsappEnabled: Boolean(cfg.whatsappEnabled),
    whatsappMode: cfg.whatsappMode || 'webhook',
    whatsappWebhookUrl: cfg.whatsappWebhookUrl || '',
    whatsappWebhookFormat: cfg.whatsappWebhookFormat || 'generic',
    whatsappWebhookToken: cfg.whatsappWebhookToken || '',
    whatsappGroupId: cfg.whatsappGroupId || '',
    whatsappCloudToken: cfg.whatsappCloudToken || '',
    whatsappPhoneNumberId: cfg.whatsappPhoneNumberId || '',
    whatsappRecipients,
  };
}

export async function getWeeklyScheduleStatus() {
  try {
    const res = await fetch('/api/schedule/status');
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return await res.json();
  } catch {
    return { ok: false, error: 'Bot scheduler unreachable.' };
  }
}

export async function syncWeeklyScheduleConfig({ weeklyReminder, messagingConfig, users = [], firebaseUser }) {
  if (!firebaseUser) return { ok: false, error: 'Not signed in.' };
  const idToken = await firebaseUser.getIdToken();
  const payload = {
    ...(weeklyReminder || {}),
    channelConfig: buildChannelPayload(messagingConfig, users),
  };

  const res = await fetch('/api/schedule/config', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
}

export async function sendWeeklyScheduleTest({ weeklyReminder, messagingConfig, users = [], firebaseUser }) {
  if (!firebaseUser) return { ok: false, error: 'Not signed in.' };
  const idToken = await firebaseUser.getIdToken();
  const res = await fetch('/api/schedule/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      message: weeklyReminder?.message || '',
      timezone: weeklyReminder?.timezone || 'Asia/Colombo',
      channelConfig: buildChannelPayload(messagingConfig, users),
    }),
  });
  return await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
}

const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatWeeklyDaysLabel(days = []) {
  if (!Array.isArray(days) || days.length === 0) return '';
  return [...new Set(days.map(Number))]
    .sort((a, b) => a - b)
    .map((d) => SHORT_DAY_NAMES[d] || '')
    .filter(Boolean)
    .join(', ');
}

export function buildRecurringSessionDraft(session, appUrl = '') {
  const lines = [];
  if (session?.type === 'gym') {
    lines.push('🏋️ *GYM & CONDITIONING*');
  } else if (session?.type === 'match') {
    lines.push('🏆 *PRACTICE MATCH*');
  } else {
    lines.push('🔥 *MAT PRACTICE*');
  }

  if (session?.title) lines.push(`*${session.title}*`);
  const timeRange =
    session?.startTime && session?.endTime
      ? `${formatTime12h(session.startTime)} – ${formatTime12h(session.endTime)}`
      : session?.startTime
      ? formatTime12h(session.startTime)
      : '';
  lines.push(`📅 {today} ({date})${timeRange ? ` · ${timeRange}` : ''}`);
  lines.push(`📍 Venue: ${session?.location || 'Main Kabaddi Mat'}`);
  if (session?.notes) lines.push('', session.notes);
  lines.push('', 'Arrive on time and scan the Coach QR code to mark attendance!');

  if (appUrl && !isLocalhostUrl(appUrl)) {
    lines.push('', `🔗 ${appUrl}`);
  }
  return lines.join('\n');
}

export async function syncSessionWeeklyJob({
  session,
  recurringBroadcast,
  messagingConfig,
  users = [],
  firebaseUser,
  remove = false,
}) {
  if (!firebaseUser || !session?.id) return { ok: false, error: 'Missing user or session.' };
  const idToken = await firebaseUser.getIdToken();
  const payload = remove
    ? { sessionId: session.id, remove: true }
    : {
        sessionId: session.id,
        title: session.title || 'Mat Practice',
        type: session.type || 'practice',
        enabled: Boolean(recurringBroadcast?.enabled),
        days: Array.isArray(recurringBroadcast?.days) ? recurringBroadcast.days : [2, 4],
        time: recurringBroadcast?.time || '05:00',
        timezone: recurringBroadcast?.timezone || 'Asia/Colombo',
        message: recurringBroadcast?.message || buildRecurringSessionDraft(session, messagingConfig?.appUrl),
        channelConfig: buildChannelPayload(messagingConfig, users),
      };

  const res = await fetch('/api/schedule/session-job', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
}

export function buildWhatsAppDirectShareUrl(session, users = [], customText = '') {
  const text =
    (customText || '').trim() ||
    (session?.customBroadcastMessage || '').trim() ||
    buildEditableBroadcastDraft(session?.type || 'practice', session || {}, users);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
