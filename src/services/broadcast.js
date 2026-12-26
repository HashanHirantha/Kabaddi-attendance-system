import { TEAM_NAME } from '../firebase';
import { addBroadcastLog, DEFAULT_MESSAGING_CONFIG } from './db';
import { formatDateTime } from '../utils/metrics';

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
            name: session.teams.teamA.name || 'Team A',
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
    teams,
  };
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
  const appUrl =
    (cfg.appUrl || '').trim() ||
    (typeof window !== 'undefined' ? window.location.origin : '');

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
      title: data?.title || (eventType === 'test' ? 'Test Connection' : 'Team Broadcast'),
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

export function buildWhatsAppDirectShareUrl(session, users = []) {
  const resolved = resolveMatchDataForBroadcast(session, users);
  const lines = [
    `*${TEAM_NAME.toUpperCase()} — ${(resolved.type || 'practice').toUpperCase()}*`,
    `*${resolved.title}*`,
    `Date: ${formatDateTime(resolved.date, resolved.startTime)}${resolved.endTime ? ` - ${resolved.endTime}` : ''}`,
    `Venue: ${resolved.location || 'Main Ground'}`,
  ];

  if (resolved.type === 'match' && resolved.teams) {
    const formatSquad = (team, label) => {
      if (!team) return;
      lines.push('', `*${label}: ${team.name}*`);
      if (team.playing7?.length) {
        lines.push('_Playing 7:_');
        team.playing7.forEach((p, i) => {
          lines.push(`${i + 1}. ${p.jerseyNumber ? `#${p.jerseyNumber} ` : ''}${p.name}${p.isCaptain ? ' [C]' : ''}${p.position ? ` (${p.position})` : ''}`);
        });
      }
      if (team.substitutes?.length) {
        lines.push(`_Substitutes:_ ${team.substitutes.map((p) => p.name).join(', ')}`);
      }
    };
    formatSquad(resolved.teams.teamA, 'Team A');
    if (resolved.matchType === 'external') {
      lines.push('', `*Opponent:* ${resolved.opponentName || 'Visiting Club'}`);
    } else {
      formatSquad(resolved.teams.teamB, 'Team B');
    }
  }

  if (resolved.notes) lines.push('', `Notes: ${resolved.notes}`);
  lines.push('', 'Scan the QR code in the Kabaddi app upon arrival!');

  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
