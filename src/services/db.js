import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { calculateBmi, generateShortCode, getBmiInfo, todayIsoDate } from '../utils/metrics';

function assertDb() {
  if (!db) {
    throw new Error('Firebase is not configured. Add your Firebase keys to .env.');
  }
}

export async function ensureUserProfile(firebaseUser, extra = {}, { overwriteRegistration = false } = {}) {
  assertDb();
  const userRef = doc(db, 'users', firebaseUser.uid);
  const existing = await getDoc(userRef);

  const heightCm = Number(extra.heightCm) || null;
  const weightKg = Number(extra.weightKg) || null;
  const bmi = calculateBmi(weightKg, heightCm);

  if (existing.exists()) {
    const existingData = existing.data();
    // If called right after email/password registration, merge all submitted signup details
    if (overwriteRegistration) {
      const mergedHeight = heightCm ?? existingData.heightCm ?? null;
      const mergedWeight = weightKg ?? existingData.weightKg ?? null;
      const mergedBmi = calculateBmi(mergedWeight, mergedHeight);
      const patch = {
        ...(extra.displayName ? { displayName: extra.displayName } : {}),
        ...(extra.position ? { position: extra.position } : {}),
        ...(extra.jerseyNumber !== undefined && extra.jerseyNumber !== '' ? { jerseyNumber: extra.jerseyNumber } : {}),
        ...(extra.age ? { age: Number(extra.age) } : {}),
        ...(extra.dateOfBirth ? { dateOfBirth: extra.dateOfBirth } : {}),
        ...(extra.gender ? { gender: extra.gender } : {}),
        ...(extra.bloodGroup ? { bloodGroup: extra.bloodGroup } : {}),
        ...(extra.phone ? { phone: extra.phone } : {}),
        ...(extra.emergencyContact ? { emergencyContact: extra.emergencyContact } : {}),
        ...(extra.registrationNo ? { registrationNo: extra.registrationNo } : {}),
        ...(extra.facultyBatch ? { facultyBatch: extra.facultyBatch } : {}),
        ...(extra.experienceLevel ? { experienceLevel: extra.experienceLevel } : {}),
        ...(extra.dominantSide ? { dominantSide: extra.dominantSide } : {}),
        ...(extra.medicalNotes ? { medicalNotes: extra.medicalNotes } : {}),
        ...(extra.targetWeightKg ? { targetWeightKg: Number(extra.targetWeightKg) } : {}),
        ...(extra.bio ? { bio: extra.bio } : {}),
        heightCm: mergedHeight,
        weightKg: mergedWeight,
        bmi: mergedBmi,
        bmiCategory: getBmiInfo(mergedBmi).label,
        updatedAt: new Date().toISOString(),
      };
      await updateDoc(userRef, patch);
      return { id: existing.id, ...existingData, ...patch };
    }
    return { id: existing.id, ...existingData };
  }

  // Check if this is the very first user -> promote to admin automatically
  const setupRef = doc(db, 'meta', 'setup');
  const setupSnap = await getDoc(setupRef);
  let assignedRole = 'player';
  if (!setupSnap.exists()) {
    assignedRole = 'admin';
  }

  const profile = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    displayName: extra.displayName || firebaseUser.displayName || 'Kabaddi Player',
    role: assignedRole,
    position: extra.position || 'All-Rounder',
    jerseyNumber: extra.jerseyNumber || '',
    age: Number(extra.age) || null,
    dateOfBirth: extra.dateOfBirth || '',
    gender: extra.gender || 'Male',
    bloodGroup: extra.bloodGroup || '',
    phone: extra.phone || '',
    emergencyContact: extra.emergencyContact || '',
    registrationNo: extra.registrationNo || '',
    facultyBatch: extra.facultyBatch || '',
    experienceLevel: extra.experienceLevel || 'Intermediate',
    dominantSide: extra.dominantSide || 'Right',
    medicalNotes: extra.medicalNotes || '',
    heightCm,
    weightKg,
    bmi,
    bmiCategory: getBmiInfo(bmi).label,
    targetWeightKg: Number(extra.targetWeightKg) || null,
    bio: extra.bio || '',
    playerCode: generateShortCode('KBD', 5),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await setDoc(userRef, profile);

  if (assignedRole === 'admin') {
    try {
      await setDoc(setupRef, {
        adminUid: firebaseUser.uid,
        adminEmail: firebaseUser.email || '',
        createdAt: new Date().toISOString(),
      });
    } catch {
      // If another user raced to claim setup, continue safely
    }
  }

  return profile;
}

export function subscribeUserProfile(uid, callback) {
  assertDb();
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}

export async function updateUserProfile(uid, updates) {
  assertDb();
  const payload = { ...updates, updatedAt: new Date().toISOString() };
  if ('heightCm' in payload || 'weightKg' in payload) {
    const snap = await getDoc(doc(db, 'users', uid));
    const current = snap.exists() ? snap.data() : {};
    const h = 'heightCm' in payload ? Number(payload.heightCm) || null : current.heightCm;
    const w = 'weightKg' in payload ? Number(payload.weightKg) || null : current.weightKg;
    const bmi = calculateBmi(w, h);
    payload.heightCm = h;
    payload.weightKg = w;
    payload.bmi = bmi;
    payload.bmiCategory = getBmiInfo(bmi).label;
  }
  await updateDoc(doc(db, 'users', uid), payload);
}

export function subscribeAllUsers(callback) {
  assertDb();
  return onSnapshot(collection(db, 'users'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
    callback(list);
  });
}

// ---------------- Growth Logs ----------------

export function subscribeGrowthLogs(uid, callback) {
  assertDb();
  const q = query(collection(db, 'users', uid, 'growthLogs'), orderBy('date', 'asc'));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export async function addGrowthLog(uid, entry) {
  assertDb();
  const heightCm = Number(entry.heightCm) || null;
  const weightKg = Number(entry.weightKg) || null;
  const bmi = calculateBmi(weightKg, heightCm);

  const docData = {
    date: entry.date || todayIsoDate(),
    heightCm,
    weightKg,
    bmi,
    bodyFatPct: entry.bodyFatPct ? Number(entry.bodyFatPct) : null,
    sprint40mSec: entry.sprint40mSec ? Number(entry.sprint40mSec) : null,
    verticalJumpCm: entry.verticalJumpCm ? Number(entry.verticalJumpCm) : null,
    plankSec: entry.plankSec ? Number(entry.plankSec) : null,
    squatKg: entry.squatKg ? Number(entry.squatKg) : null,
    benchKg: entry.benchKg ? Number(entry.benchKg) : null,
    raidRating: entry.raidRating ? Number(entry.raidRating) : null,
    tackleRating: entry.tackleRating ? Number(entry.tackleRating) : null,
    staminaRating: entry.staminaRating ? Number(entry.staminaRating) : null,
    notes: (entry.notes || '').trim(),
    createdAt: new Date().toISOString(),
  };

  await addDoc(collection(db, 'users', uid, 'growthLogs'), docData);

  // Also sync latest height/weight/BMI back onto main profile
  if (heightCm || weightKg) {
    await updateUserProfile(uid, {
      ...(heightCm ? { heightCm } : {}),
      ...(weightKg ? { weightKg } : {}),
    });
  }
}

export async function deleteGrowthLog(uid, logId) {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'growthLogs', logId));
}

// ---------------- AI Coach Reports ----------------

export function subscribeAiReports(uid, callback) {
  assertDb();
  const q = query(collection(db, 'users', uid, 'aiReports'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export async function saveAiReport(uid, report) {
  assertDb();
  const ref = await addDoc(collection(db, 'users', uid, 'aiReports'), {
    ...report,
    createdAt: new Date().toISOString(),
  });
  return ref.id;
}

export async function deleteAiReport(uid, reportId) {
  assertDb();
  await deleteDoc(doc(db, 'users', uid, 'aiReports', reportId));
}

// ---------------- Sessions (Practice / Gym / Practice Match) ----------------

export function subscribeSessions(callback) {
  assertDb();
  return onSnapshot(collection(db, 'sessions'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      const aKey = `${a.date || ''}T${a.startTime || '00:00'}`;
      const bKey = `${b.date || ''}T${b.startTime || '00:00'}`;
      return bKey.localeCompare(aKey);
    });
    callback(list);
  });
}

export async function createSession(sessionData, creatorProfile) {
  assertDb();
  const token = generateShortCode('', 6);
  const payload = {
    title: sessionData.title.trim(),
    type: sessionData.type || 'practice',
    date: sessionData.date || todayIsoDate(),
    startTime: sessionData.startTime || '06:30',
    endTime: sessionData.endTime || '08:30',
    location: (sessionData.location || 'Main Kabaddi Mat').trim(),
    notes: (sessionData.notes || '').trim(),
    qrToken: token,
    qrActive: sessionData.qrActive ?? true,
    qrExpiresAt: sessionData.qrExpiresAt || null,
    matchType: sessionData.matchType || 'external',
    opponentName: sessionData.opponentName || '',
    opponentNotes: sessionData.opponentNotes || '',
    customBroadcastMessage: (sessionData.customBroadcastMessage || '').trim(),
    recurringBroadcast: sessionData.recurringBroadcast || null,
    teams: sessionData.teams || null,
    createdBy: creatorProfile.uid,
    createdByName: creatorProfile.displayName || 'Coach',
    createdAt: new Date().toISOString(),
  };

  const ref = await addDoc(collection(db, 'sessions'), payload);
  return { id: ref.id, ...payload };
}

export async function updateSession(sessionId, updates) {
  assertDb();
  await updateDoc(doc(db, 'sessions', sessionId), {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

export async function rotateSessionQrToken(sessionId) {
  assertDb();
  const nextToken = generateShortCode('', 6);
  await updateDoc(doc(db, 'sessions', sessionId), {
    qrToken: nextToken,
    qrActive: true,
    updatedAt: new Date().toISOString(),
  });
  return nextToken;
}

export async function deleteSession(sessionId) {
  assertDb();
  await deleteDoc(doc(db, 'sessions', sessionId));
}

// ---------------- Attendance ----------------

export function subscribeAllAttendance(callback) {
  assertDb();
  return onSnapshot(collection(db, 'attendance'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (b.checkedInAt || '').localeCompare(a.checkedInAt || ''));
    callback(list);
  });
}

export function subscribeUserAttendance(uid, callback) {
  assertDb();
  const q = query(collection(db, 'attendance'), where('userId', '==', uid));
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (b.checkedInAt || '').localeCompare(a.checkedInAt || ''));
    callback(list);
  });
}

export async function markAttendance({
  session,
  player,
  method = 'qr-self',
  markedByUid,
  gymFocus = '',
  gymDurationMin = null,
}) {
  assertDb();
  const recordId = `${session.id}_${player.uid}`;
  const ref = doc(db, 'attendance', recordId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    return { alreadyCheckedIn: true, record: { id: existing.id, ...existing.data() } };
  }

  const record = {
    sessionId: session.id,
    sessionTitle: session.title,
    sessionType: session.type,
    sessionDate: session.date,
    userId: player.uid,
    playerName: player.displayName || 'Player',
    position: player.position || 'All-Rounder',
    jerseyNumber: player.jerseyNumber || '',
    method,
    gymFocus: session.type === 'gym' ? gymFocus || 'Full Body Strength' : '',
    gymDurationMin: session.type === 'gym' && gymDurationMin ? Number(gymDurationMin) : null,
    markedBy: markedByUid || player.uid,
    checkedInAt: new Date().toISOString(),
    createdAtServer: serverTimestamp(),
  };

  await setDoc(ref, record);
  return { alreadyCheckedIn: false, record: { id: recordId, ...record } };
}

export async function removeAttendance(recordId) {
  assertDb();
  await deleteDoc(doc(db, 'attendance', recordId));
}

export async function findSessionByToken(token) {
  assertDb();
  const normalized = String(token || '').trim().toUpperCase();
  const q = query(collection(db, 'sessions'), where('qrToken', '==', normalized));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

export async function findSessionById(sessionId) {
  assertDb();
  const snap = await getDoc(doc(db, 'sessions', sessionId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function findPlayerByCode(playerCode) {
  assertDb();
  const normalized = String(playerCode || '').trim().toUpperCase();
  const q = query(collection(db, 'users'), where('playerCode', '==', normalized));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

// ---------------- Reminders / Announcements ----------------

export function subscribeReminders(callback) {
  assertDb();
  return onSnapshot(collection(db, 'reminders'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    callback(list);
  });
}

export async function createReminder(reminderData, creatorProfile) {
  assertDb();
  await addDoc(collection(db, 'reminders'), {
    title: reminderData.title.trim(),
    message: reminderData.message.trim(),
    sessionId: reminderData.sessionId || null,
    sessionDate: reminderData.sessionDate || todayIsoDate(),
    priority: reminderData.priority || 'normal',
    createdBy: creatorProfile.uid,
    createdByName: creatorProfile.displayName || 'Coach',
    createdAt: new Date().toISOString(),
  });
}

export async function deleteReminder(reminderId) {
  assertDb();
  await deleteDoc(doc(db, 'reminders', reminderId));
}

// ---------------- Bot Messaging Config & Broadcast Logs ----------------

export const DEFAULT_MESSAGING_CONFIG = {
  autoBroadcastPractice: true,
  autoBroadcastGym: true,
  autoBroadcastMatch: true,
  autoBroadcastReminder: true,
  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  telegramThreadId: '',
  whatsappEnabled: false,
  whatsappMode: 'webhook', // 'webhook' | 'meta-cloud'
  whatsappWebhookUrl: '',
  whatsappWebhookFormat: 'generic', // 'generic' | 'evolution' | 'green-api' | 'ultramsg'
  whatsappWebhookToken: '',
  whatsappGroupId: '',
  whatsappCloudToken: '',
  whatsappPhoneNumberId: '',
  whatsappRecipientsText: '',
  includeRosterPhones: true,
  appUrl: '',
  weeklyReminder: {
    enabled: true,
    days: [1, 3], // Monday & Wednesday (for Tuesday & Thursday practice)
    time: '18:00',
    timezone: 'Asia/Colombo',
    message:
      '🔥 *PRACTICE REMINDER*\nTomorrow ({tomorrow}) is Kabaddi Practice Day!\n📅 Practice Days: Tuesday & Thursday\n📍 Venue: E\'Fac Indoor Stadium\n\nArrive 20 min early for warm-up and scan the QR code for attendance!',
  },
};

export function subscribeMessagingConfig(callback) {
  assertDb();
  return onSnapshot(doc(db, 'config', 'messaging'), (snap) => {
    callback(
      snap.exists()
        ? { ...DEFAULT_MESSAGING_CONFIG, ...snap.data() }
        : { ...DEFAULT_MESSAGING_CONFIG }
    );
  });
}

export async function saveMessagingConfig(config, updatedByUid) {
  assertDb();
  await setDoc(
    doc(db, 'config', 'messaging'),
    {
      ...DEFAULT_MESSAGING_CONFIG,
      ...config,
      updatedBy: updatedByUid,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function subscribeBroadcastLogs(callback) {
  assertDb();
  return onSnapshot(collection(db, 'broadcastLogs'), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    callback(list.slice(0, 30));
  });
}

export async function addBroadcastLog(entry) {
  assertDb();
  await addDoc(collection(db, 'broadcastLogs'), {
    ...entry,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteBroadcastLog(logId) {
  assertDb();
  await deleteDoc(doc(db, 'broadcastLogs', logId));
}
