export const KABADDI_POSITIONS = [
  'Raider',
  'Left Corner',
  'Right Corner',
  'Left Cover',
  'Right Cover',
  'All-Rounder',
];

export const GENDER_OPTIONS = ['Male', 'Female', 'Other'];

export const BLOOD_GROUP_OPTIONS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const EXPERIENCE_LEVELS = ['Beginner', 'Intermediate', 'University / Club', 'District / National'];

export const DOMINANT_SIDES = ['Right', 'Left', 'Both'];

export const GYM_FOCUS_OPTIONS = [
  'Legs & Explosive Power',
  'Upper Body & Grip Strength',
  'Core & Rotational Stability',
  'HIIT & Raid Stamina',
  'Mobility & Recovery',
  'Full Body Strength',
];

export const SESSION_TYPES = {
  practice: {
    label: 'Mat / Court Practice',
    shortLabel: 'Practice',
    color: '#f97316',
    badgeClass: 'badge-orange',
  },
  gym: {
    label: 'Gym & Conditioning',
    shortLabel: 'Gym',
    color: '#10b981',
    badgeClass: 'badge-emerald',
  },
  match: {
    label: 'Practice Match',
    shortLabel: 'Match',
    color: '#3b82f6',
    badgeClass: 'badge-blue',
  },
};

export function calculateBmi(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm);
  if (!w || !h || w <= 0 || h <= 0) return null;
  const heightM = h / 100;
  return Number((w / (heightM * heightM)).toFixed(1));
}

export function getBmiInfo(bmi) {
  if (bmi == null || Number.isNaN(Number(bmi))) {
    return {
      label: 'Not set',
      tone: 'muted',
      advice: 'Add your height and weight in Profile to track BMI.',
      gaugePct: 0,
    };
  }
  const value = Number(bmi);
  const clamped = Math.max(14, Math.min(36, value));
  const gaugePct = Math.round(((clamped - 14) / (36 - 14)) * 100);

  if (value < 18.5) {
    return {
      label: 'Underweight',
      tone: 'blue',
      advice: 'Focus on lean muscle mass & calorie surplus for stronger tackles and raid stability.',
      gaugePct,
    };
  }
  if (value < 25) {
    return {
      label: 'Optimal Athletic',
      tone: 'emerald',
      advice: 'Strong Kabaddi agility-to-power zone. Maintain lean mass and explosive speed.',
      gaugePct,
    };
  }
  if (value < 27.5) {
    return {
      label: 'Power / Heavy Athletic',
      tone: 'amber',
      advice: 'Common for muscular corners/covers. Monitor body fat % and sprint agility.',
      gaugePct,
    };
  }
  if (value < 30) {
    return {
      label: 'Overweight',
      tone: 'orange',
      advice: 'Prioritize conditioning, HIIT cardio, and clean nutrition to stay under weight limits.',
      gaugePct,
    };
  }
  return {
    label: 'High BMI',
    tone: 'red',
    advice: 'Structured fat-loss & joint-safe conditioning recommended alongside coach guidance.',
    gaugePct,
  };
}

export function getKabaddiWeightBracket(weightKg) {
  const w = Number(weightKg);
  if (!w || w <= 0) return 'Unassigned';
  if (w <= 55) return 'Sub-Junior (<= 55 kg)';
  if (w <= 70) return 'Junior / Lightweight (<= 70 kg)';
  if (w <= 85) return 'Senior Standard (<= 85 kg)';
  return 'Above Senior Limit (> 85 kg)';
}

export function getHealthyWeightRange(heightCm) {
  const h = Number(heightCm);
  if (!h || h <= 0) return null;
  const m = h / 100;
  return {
    min: Number((19.5 * m * m).toFixed(1)),
    max: Number((24.9 * m * m).toFixed(1)),
  };
}

export function formatDateTime(dateStr, timeStr) {
  if (!dateStr) return 'TBD';
  try {
    const dt = new Date(`${dateStr}T${timeStr || '00:00'}:00`);
    return dt.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }) + (timeStr ? ` · ${formatTime12h(timeStr)}` : '');
  } catch {
    return `${dateStr} ${timeStr || ''}`.trim();
  }
}

export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr || '00'} ${period}`;
}

export function getSessionStartDate(session) {
  if (!session?.date) return null;
  return new Date(`${session.date}T${session.startTime || '06:00'}:00`);
}

export function getCountdownLabel(targetDate) {
  if (!targetDate) return '';
  const diffMs = targetDate.getTime() - Date.now();
  if (diffMs <= 0) {
    const minsAgo = Math.abs(Math.round(diffMs / 60000));
    if (minsAgo < 120) return 'Live / In Progress';
    return 'Completed';
  }
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;

  if (days > 0) return `In ${days}d ${hours}h`;
  if (hours > 0) return `In ${hours}h ${mins}m`;
  return `In ${mins} min`;
}

export function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateShortCode(prefix = 'KBD', len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return prefix ? `${prefix}-${out}` : out;
}

export function computeAttendanceStats(sessions, attendanceList, userId) {
  const now = new Date();
  const pastOrTodaySessions = sessions.filter((s) => {
    const d = getSessionStartDate(s);
    return d && d.getTime() <= now.getTime() + 12 * 3600 * 1000;
  });

  const userRecords = userId
    ? attendanceList.filter((a) => a.userId === userId)
    : attendanceList;

  const totalAttended = userRecords.length;
  const gymAttended = userRecords.filter((a) => a.sessionType === 'gym').length;
  const practiceAttended = userRecords.filter((a) => a.sessionType === 'practice').length;
  const matchAttended = userRecords.filter((a) => a.sessionType === 'match').length;

  const totalSessionsCount = Math.max(pastOrTodaySessions.length, totalAttended);
  const ratePct = totalSessionsCount > 0
    ? Math.min(100, Math.round((totalAttended / totalSessionsCount) * 100))
    : 0;

  const gymSessionsCount = pastOrTodaySessions.filter((s) => s.type === 'gym').length;
  const gymRatePct = gymSessionsCount > 0
    ? Math.min(100, Math.round((gymAttended / Math.max(gymSessionsCount, gymAttended)) * 100))
    : 0;

  // Compute recent check-in streak by distinct dates
  const uniqueDates = [...new Set(userRecords.map((r) => r.sessionDate).filter(Boolean))].sort().reverse();
  let streak = 0;
  if (uniqueDates.length > 0) {
    streak = 1;
    for (let i = 0; i < uniqueDates.length - 1; i += 1) {
      const a = new Date(`${uniqueDates[i]}T00:00:00`);
      const b = new Date(`${uniqueDates[i + 1]}T00:00:00`);
      const diffDays = Math.round((a - b) / (1000 * 3600 * 24));
      if (diffDays <= 3) streak += 1;
      else break;
    }
  }

  return {
    totalAttended,
    gymAttended,
    practiceAttended,
    matchAttended,
    totalSessionsCount,
    ratePct,
    gymRatePct,
    streak,
  };
}
