const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.BOT_DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'schedule.json');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_TO_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const DEFAULT_SCHEDULE = {
  enabled: true,
  days: [1, 3], // Monday (1) & Wednesday (3) -> reminding for Tuesday & Thursday practice
  time: '18:00', // 6:00 PM local time
  timezone: process.env.TZ || 'Asia/Colombo',
  message:
    '🔥 *PRACTICE REMINDER*\nTomorrow ({tomorrow}) is Kabaddi Practice Day!\n📅 Practice Days: Tuesday & Thursday\n📍 Venue: E\'Fac Indoor Stadium\n\nArrive 20 min early for warm-up and scan the QR code for attendance!',
  lastSentDate: '',
  lastSentResult: null,
  channelConfig: null,
  // Per-session recurring weekly broadcasts (e.g., Mat Practice every Tue & Thu)
  sessionJobs: [],
};

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // Ignore if already exists
  }
}

function loadScheduleState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        ...DEFAULT_SCHEDULE,
        ...raw,
        days: Array.isArray(raw.days) ? raw.days.map(Number) : DEFAULT_SCHEDULE.days,
        sessionJobs: Array.isArray(raw.sessionJobs) ? raw.sessionJobs : [],
      };
    }
  } catch (err) {
    console.error('[scheduler] failed to read state file:', err.message);
  }
  return { ...DEFAULT_SCHEDULE };
}

function saveScheduleState(nextState) {
  ensureDataDir();
  const merged = {
    ...loadScheduleState(),
    ...nextState,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

/**
 * Returns local calendar parts in the target IANA timezone (e.g. Asia/Colombo).
 */
function getZonedNow(timezone = 'Asia/Colombo', now = new Date()) {
  let tz = timezone || 'Asia/Colombo';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(now);
  } catch {
    tz = 'Asia/Colombo';
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const dayOfWeek = SHORT_TO_INDEX[map.weekday] ?? now.getDay();
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hh = map.hour === '24' ? '00' : map.hour;
  const timeStr = `${hh}:${map.minute}`;

  return {
    timezone: tz,
    dayOfWeek,
    dayName: DAY_NAMES[dayOfWeek],
    tomorrowName: DAY_NAMES[(dayOfWeek + 1) % 7],
    dateStr,
    timeStr,
  };
}

function renderScheduledMessage(templateText, zonedNow) {
  const base = String(templateText || DEFAULT_SCHEDULE.message);
  return base
    .replace(/\{today\}/gi, zonedNow.dayName)
    .replace(/\{tomorrow\}/gi, zonedNow.tomorrowName)
    .replace(/\{date\}/gi, zonedNow.dateStr)
    .trim();
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || '18:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 18 * 60;
  return h * 60 + m;
}

function isScheduleDue(state, now = new Date()) {
  if (!state.enabled) return { due: false, reason: 'disabled' };
  const days = Array.isArray(state.days) ? state.days.map(Number) : [];
  if (days.length === 0) return { due: false, reason: 'no-days' };

  const zoned = getZonedNow(state.timezone, now);
  if (!days.includes(zoned.dayOfWeek)) {
    return { due: false, reason: 'wrong-day', zoned };
  }
  if (state.lastSentDate === zoned.dateStr) {
    return { due: false, reason: 'already-sent-today', zoned };
  }

  const nowMins = parseMinutes(zoned.timeStr);
  const targetMins = parseMinutes(state.time);
  // Fire within a 15-minute window starting at target time (resilient to brief container restarts)
  if (nowMins >= targetMins && nowMins <= targetMins + 15) {
    return { due: true, zoned };
  }

  return { due: false, reason: 'outside-time-window', zoned };
}

function getNextScheduledLabel(state, now = new Date()) {
  if (!state.enabled || !Array.isArray(state.days) || state.days.length === 0) {
    return 'Paused';
  }
  const zoned = getZonedNow(state.timezone, now);
  const nowMins = parseMinutes(zoned.timeStr);
  const targetMins = parseMinutes(state.time);
  const sortedDays = [...new Set(state.days.map(Number))].sort((a, b) => a - b);

  for (let offset = 0; offset < 7; offset += 1) {
    const candidateDay = (zoned.dayOfWeek + offset) % 7;
    if (!sortedDays.includes(candidateDay)) continue;
    if (offset === 0 && (nowMins > targetMins + 15 || state.lastSentDate === zoned.dateStr)) {
      continue;
    }
    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : DAY_NAMES[candidateDay];
    return `${label} (${DAY_NAMES[candidateDay]}) at ${state.time} (${zoned.timezone})`;
  }

  return `${DAY_NAMES[sortedDays[0]]} at ${state.time} (${zoned.timezone})`;
}

function upsertSessionJob(job) {
  const state = loadScheduleState();
  const jobs = Array.isArray(state.sessionJobs) ? [...state.sessionJobs] : [];
  const idx = jobs.findIndex((j) => j.sessionId === job.sessionId);
  const existing = idx >= 0 ? jobs[idx] : {};

  const normalized = {
    sessionId: String(job.sessionId),
    title: String(job.title || 'Mat Practice'),
    type: String(job.type || 'practice'),
    enabled: Boolean(job.enabled),
    days: Array.isArray(job.days) ? job.days.map(Number).filter((d) => d >= 0 && d <= 6) : [2, 4],
    time: typeof job.time === 'string' && /^\d{2}:\d{2}$/.test(job.time) ? job.time : '05:00',
    timezone: String(job.timezone || state.timezone || 'Asia/Colombo'),
    message: String(job.message || ''),
    lastSentDate: existing.lastSentDate || '',
    lastSentResult: existing.lastSentResult || null,
    updatedAt: new Date().toISOString(),
  };

  if (idx >= 0) jobs[idx] = normalized;
  else jobs.push(normalized);

  saveScheduleState({ sessionJobs: jobs });
  return normalized;
}

function removeSessionJob(sessionId) {
  const state = loadScheduleState();
  const jobs = (state.sessionJobs || []).filter((j) => j.sessionId !== String(sessionId));
  saveScheduleState({ sessionJobs: jobs });
  return jobs;
}

function updateSessionJobResult(sessionId, updates) {
  const state = loadScheduleState();
  const jobs = (state.sessionJobs || []).map((j) =>
    j.sessionId === String(sessionId) ? { ...j, ...updates } : j
  );
  saveScheduleState({ sessionJobs: jobs });
}

module.exports = {
  DEFAULT_SCHEDULE,
  DAY_NAMES,
  loadScheduleState,
  saveScheduleState,
  upsertSessionJob,
  removeSessionJob,
  updateSessionJobResult,
  getZonedNow,
  renderScheduledMessage,
  isScheduleDue,
  getNextScheduledLabel,
};
