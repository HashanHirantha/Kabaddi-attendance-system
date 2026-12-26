import { formatDateTime, getSessionStartDate, SESSION_TYPES } from '../utils/metrics';

const REMINDER_PREF_KEY = 'kabaddi_reminder_enabled';
const NOTIFIED_SET_KEY = 'kabaddi_notified_sessions';

export function isBrowserNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function getRemindersEnabled() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(REMINDER_PREF_KEY) === 'true';
}

export async function toggleBrowserReminders(enable) {
  if (!isBrowserNotificationSupported()) {
    return { ok: false, reason: 'Browser notifications are not supported on this device.' };
  }
  if (!enable) {
    window.localStorage.setItem(REMINDER_PREF_KEY, 'false');
    return { ok: true, enabled: false };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    window.localStorage.setItem(REMINDER_PREF_KEY, 'false');
    return {
      ok: false,
      reason: 'Notification permission was blocked. Enable it in browser settings or use Add to Calendar.',
    };
  }

  window.localStorage.setItem(REMINDER_PREF_KEY, 'true');
  return { ok: true, enabled: true };
}

export function checkAndFireDueReminders(sessions) {
  if (!isBrowserNotificationSupported()) return;
  if (!getRemindersEnabled() || Notification.permission !== 'granted') return;

  const now = Date.now();
  const leadWindowMs = 60 * 60 * 1000; // notify when within 60 mins before start
  let notified = [];
  try {
    notified = JSON.parse(window.localStorage.getItem(NOTIFIED_SET_KEY) || '[]');
  } catch {
    notified = [];
  }

  let changed = false;
  for (const s of sessions) {
    const start = getSessionStartDate(s);
    if (!start) continue;
    const diff = start.getTime() - now;
    const key = `${s.id}_${s.date}_${s.startTime}`;
    if (diff > 0 && diff <= leadWindowMs && !notified.includes(key)) {
      const meta = SESSION_TYPES[s.type] || SESSION_TYPES.practice;
      const minsLeft = Math.max(1, Math.round(diff / 60000));
      try {
        new Notification(`${meta.shortLabel} Reminder: ${s.title}`, {
          body: `Starts in ${minsLeft} min at ${s.location || 'Ground'}. Don't forget to scan QR attendance!`,
          icon: '/icon.svg',
          tag: key,
        });
        notified.push(key);
        changed = true;
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    }
  }

  if (changed) {
    window.localStorage.setItem(NOTIFIED_SET_KEY, JSON.stringify(notified.slice(-40)));
  }
}

function toIcsTimestamp(dateStr, timeStr) {
  const dt = new Date(`${dateStr}T${timeStr || '06:00'}:00`);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    dt.getUTCFullYear() +
    pad(dt.getUTCMonth() + 1) +
    pad(dt.getUTCDate()) +
    'T' +
    pad(dt.getUTCHours()) +
    pad(dt.getUTCMinutes()) +
    '00Z'
  );
}

/**
 * Downloads a standard .ics calendar event with a 30-minute phone/calendar alarm.
 * Works on iOS, Android, Google Calendar, Outlook, and Apple Calendar.
 */
export function downloadSessionIcs(session) {
  const meta = SESSION_TYPES[session.type] || SESSION_TYPES.practice;
  const start = toIcsTimestamp(session.date, session.startTime || '06:30');
  const end = toIcsTimestamp(session.date, session.endTime || '08:30');
  const safeDesc = `${meta.label} - ${session.notes || 'Scan QR code at venue to mark attendance.'}`
    .replace(/\n/g, '\\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kabaddi Squad//Attendance App//EN',
    'BEGIN:VEVENT',
    `UID:${session.id}@kabaddi-squad`,
    `DTSTAMP:${toIcsTimestamp(session.date, session.startTime)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:[${meta.shortLabel}] ${session.title}`,
    `LOCATION:${session.location || 'Main Kabaddi Ground'}`,
    `DESCRIPTION:${safeDesc}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Kabaddi ${meta.shortLabel} starts in 30 minutes`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(session.title || 'kabaddi-session').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildWhatsAppReminderText(session) {
  const meta = SESSION_TYPES[session.type] || SESSION_TYPES.practice;
  const lines = [
    `*KABADDI TEAM REMINDER — ${meta.label.toUpperCase()}*`,
    `Session: ${session.title}`,
    `When: ${formatDateTime(session.date, session.startTime)}${session.endTime ? ` - ${session.endTime}` : ''}`,
    `Venue: ${session.location || 'Main Ground'}`,
  ];
  if (session.type === 'match' && session.teams) {
    lines.push(
      `Matchup: ${session.teams.teamA?.name || 'Team A'} vs ${
        session.matchType === 'external'
          ? session.opponentName || 'Opponent'
          : session.teams.teamB?.name || 'Team B'
      }`
    );
  }
  if (session.notes) lines.push(`Note: ${session.notes}`);
  lines.push('Please arrive 15 min early and scan the QR code for attendance!');
  return lines.join('\n');
}
