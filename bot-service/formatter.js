function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

function formatTeamBlock(team, label, html = false) {
  if (!team) return [];
  const bold = (s) => (html ? `<b>${escapeHtml(s)}</b>` : `*${s}*`);
  const safe = (s) => (html ? escapeHtml(s) : s);

  const scoreStr =
    team.score !== null && team.score !== undefined && team.score !== ''
      ? ` (Score: ${team.score})`
      : '';

  const lines = ['', `${bold(`${label}: ${team.name || label}`)}${safe(scoreStr)}`];

  const playing7 = Array.isArray(team.playing7) ? team.playing7 : [];
  if (playing7.length > 0) {
    lines.push(html ? '<i>Playing 7:</i>' : '_Playing 7:_');
    playing7.forEach((p, idx) => {
      const jersey = p.jerseyNumber ? `#${p.jerseyNumber} ` : '';
      const pos = p.position ? ` (${p.position})` : '';
      const cap = p.isCaptain ? ' [C]' : '';
      lines.push(`  ${idx + 1}. ${safe(`${jersey}${p.name}${cap}${pos}`)}`);
    });
  } else {
    lines.push('  Lineup TBD');
  }

  const subs = Array.isArray(team.substitutes) ? team.substitutes : [];
  if (subs.length > 0) {
    const subNames = subs.map((p) => (p.jerseyNumber ? `#${p.jerseyNumber} ${p.name}` : p.name)).join(', ');
    lines.push(`${html ? '<i>Substitutes:</i>' : '_Substitutes:_'} ${safe(subNames)}`);
  }

  return lines;
}

/**
 * Builds both Telegram HTML and WhatsApp Markdown-style plain text
 * for practice dates, gym slots, practice match squads, and team reminders.
 */
function buildBroadcastMessages(payload) {
  const { eventType, teamName = 'Kabaddi Squad', appUrl = '', data = {} } = payload;

  const make = (html) => {
    const bold = (s) => (html ? `<b>${escapeHtml(s)}</b>` : `*${s}*`);
    const safe = (s) => (html ? escapeHtml(s) : s);
    const lines = [];

    if (eventType === 'test') {
      lines.push(`🔥 ${bold(`${teamName} — Bot Connected!`)}`);
      lines.push('');
      lines.push(
        safe(
          data.message ||
            'Automated Kabaddi team broadcasts are live. Practice dates, gym sessions, and Playing 7 match squads will be posted here automatically.'
        )
      );
    } else if (eventType === 'reminder') {
      const icon = data.priority === 'urgent' ? '🚨' : '📢';
      const tag = data.priority === 'urgent' ? 'IMPORTANT REMINDER' : 'TEAM ANNOUNCEMENT';
      lines.push(`${icon} ${bold(`${teamName} · ${tag}`)}`);
      lines.push(`${bold(data.title || 'Team Update')}`);
      if (data.sessionDate) lines.push(`📅 Date: ${safe(data.sessionDate)}`);
      lines.push('');
      lines.push(safe(data.message || ''));
      if (data.createdByName) lines.push('', `— ${safe(data.createdByName)}`);
    } else if (eventType === 'gym') {
      lines.push(`🏋️ ${bold(`${teamName} · GYM & CONDITIONING`)}`);
      lines.push(`${bold(data.title || 'Gym Session')}`);
      lines.push(`📅 ${safe(formatDateReadable(data.date, data.startTime, data.endTime))}`);
      lines.push(`📍 Venue: ${safe(data.location || 'Team Gym')}`);
      if (data.notes) lines.push(`📝 Plan: ${safe(data.notes)}`);
      lines.push('', safe('Select your workout focus in the app and scan the Gym QR code upon arrival!'));
    } else if (eventType === 'match') {
      lines.push(`🏆 ${bold(`${teamName} · PRACTICE MATCH & SQUAD`)}`);
      lines.push(`${bold(data.title || 'Practice Match')}`);
      lines.push(`📅 ${safe(formatDateReadable(data.date, data.startTime, data.endTime))}`);
      lines.push(`📍 Venue: ${safe(data.location || 'Main Kabaddi Ground')}`);

      if (data.teams) {
        lines.push(...formatTeamBlock(data.teams.teamA, 'Team A', html));
        if (data.matchType === 'external') {
          const oppScore =
            data.teams.teamB?.score !== null &&
            data.teams.teamB?.score !== undefined &&
            data.teams.teamB?.score !== ''
              ? ` (Score: ${data.teams.teamB.score})`
              : '';
          lines.push('', `${bold(`Opponent: ${data.opponentName || data.teams.teamB?.name || 'Visiting Club'}`)}${safe(oppScore)}`);
        } else {
          lines.push(...formatTeamBlock(data.teams.teamB, 'Team B', html));
        }
      }

      if (data.notes) lines.push('', `📝 ${safe(data.notes)}`);
      lines.push('', safe('Arrive 15 min early for warm-up and scan the Match QR for attendance!'));
    } else {
      // Default: Mat / Court Practice
      lines.push(`🔥 ${bold(`${teamName} · MAT PRACTICE SCHEDULED`)}`);
      lines.push(`${bold(data.title || 'Kabaddi Practice')}`);
      lines.push(`📅 ${safe(formatDateReadable(data.date, data.startTime, data.endTime))}`);
      lines.push(`📍 Venue: ${safe(data.location || 'Main Kabaddi Mat')}`);
      if (data.notes) lines.push(`📝 Notes: ${safe(data.notes)}`);
      lines.push('', safe('Arrive on time and scan the Coach QR code to mark attendance!'));
    }

    if (appUrl) {
      lines.push('', `🔗 ${safe(appUrl)}`);
    }

    return lines.join('\n');
  };

  return {
    telegramHtml: make(true),
    whatsappText: make(false),
  };
}

module.exports = { buildBroadcastMessages };
