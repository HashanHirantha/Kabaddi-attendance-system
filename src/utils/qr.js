/**
 * QR payload protocol for Kabaddi Squad Attendance.
 * Supports two QR formats:
 * 1. Session Check-In QR (displayed by Coach/Admin, scanned by Player):
 *    JSON: { "v": 1, "kind": "session", "sessionId": "...", "token": "AB12CD" }
 *    Also supports direct code entry like "AB12CD".
 *
 * 2. Player Badge QR (shown on Player's Profile, scanned by Coach/Admin at gate):
 *    JSON: { "v": 1, "kind": "player", "uid": "...", "code": "KBD-XXXX" }
 */

export function encodeSessionQr(session) {
  return JSON.stringify({
    v: 1,
    kind: 'session',
    sessionId: session.id,
    token: session.qrToken,
    type: session.type,
  });
}

export function encodePlayerQr(profile) {
  return JSON.stringify({
    v: 1,
    kind: 'player',
    uid: profile.uid,
    code: profile.playerCode || '',
    name: profile.displayName || '',
  });
}

export function parseQrPayload(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  try {
    const parsed = JSON.parse(text);
    if (parsed && parsed.kind === 'session' && parsed.sessionId && parsed.token) {
      return {
        kind: 'session',
        sessionId: String(parsed.sessionId),
        token: String(parsed.token).toUpperCase(),
        type: parsed.type || 'practice',
      };
    }
    if (parsed && parsed.kind === 'player' && parsed.uid) {
      return {
        kind: 'player',
        uid: String(parsed.uid),
        code: String(parsed.code || ''),
        name: String(parsed.name || ''),
      };
    }
  } catch {
    // Not JSON: treat as manual token or player code
  }

  const normalized = text.toUpperCase();
  if (normalized.startsWith('KBD-')) {
    return { kind: 'player-code', code: normalized };
  }

  return { kind: 'session-token', token: normalized };
}
