function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isLocalhostUrl(url) {
  if (!url) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(String(url).trim());
}

function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [hStr, mStr] = String(timeStr).split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr || '00'} ${period}`;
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

/**
 * Converts WhatsApp-style *bold* and _italic_ into safe Telegram HTML
 * while preserving the admin's exact text and line breaks.
 */
function plainToTelegramHtml(text) {
  return escapeHtml(text)
    .replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])_([^_\n]+)_([\s).,!?]|$)/g, '$1<i>$2</i>$3');
}

function formatSquadLines(team, label) {
  if (!team) return [];
  const playing7 = Array.isArray(team.playing7) ? team.playing7 : [];
  const subs = Array.isArray(team.substitutes) ? team.substitutes : [];
  const hasScore = team.score !== null && team.score !== undefined && team.score !== '';

  if (playing7.length === 0 && subs.length === 0 && !hasScore) {
    return [];
  }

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
 * Builds Telegram HTML and WhatsApp text.
 * If `customMessage` is provided, sends the admin's exact message verbatim (no forced template).
 */
function buildBroadcastMessages(payload) {
  const { eventType, teamName = 'Kabaddi Squad', appUrl = '', data = {}, customMessage = '' } = payload;

  const trimmedCustom = String(customMessage || '').trim();
  if (trimmedCustom) {
    return {
      whatsappText: trimmedCustom,
      telegramHtml: plainToTelegramHtml(trimmedCustom),
    };
  }

  const lines = [];

  if (eventType === 'test') {
    lines.push(`🔥 *${teamName} — Bot Connected!*`);
    lines.push('');
    lines.push(
      data.message ||
        'Automated Kabaddi team broadcasts are live. Practice dates, gym sessions, and practice matches can be posted here.'
    );
  } else if (eventType === 'reminder') {
    const icon = data.priority === 'urgent' ? '🚨' : '📢';
    const tag = data.priority === 'urgent' ? 'IMPORTANT REMINDER' : 'TEAM ANNOUNCEMENT';
    lines.push(`${icon} *${tag}*`);
    if (data.title) lines.push(`*${data.title}*`);
    if (data.sessionDate) lines.push(`📅 Date: ${data.sessionDate}`);
    if (data.message) lines.push('', data.message);
    if (data.createdByName) lines.push('', `— ${data.createdByName}`);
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
      lines.push(...formatSquadLines(data.teams?.teamA, 'Our Squad'));
    } else if (data.teams) {
      lines.push(...formatSquadLines(data.teams.teamA, 'Team A'));
      lines.push(...formatSquadLines(data.teams.teamB, 'Team B'));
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

  // Only include app URL if admin explicitly configured a real public URL (never localhost)
  if (appUrl && !isLocalhostUrl(appUrl)) {
    lines.push('', `🔗 ${appUrl}`);
  }

  const whatsappText = lines.join('\n');
  return {
    whatsappText,
    telegramHtml: plainToTelegramHtml(whatsappText),
  };
}

module.exports = { buildBroadcastMessages };
