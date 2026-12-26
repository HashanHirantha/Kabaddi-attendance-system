import React, { useState } from 'react';
import { Bell, BellRing, CalendarPlus, MapPin, Share2 } from 'lucide-react';
import {
  formatDateTime,
  getCountdownLabel,
  getSessionStartDate,
  SESSION_TYPES,
} from '../utils/metrics';
import {
  buildWhatsAppReminderText,
  downloadSessionIcs,
  getRemindersEnabled,
  toggleBrowserReminders,
} from '../services/reminders';

export default function ReminderBanner({ nextSession }) {
  const [enabled, setEnabled] = useState(() => getRemindersEnabled());
  const [feedback, setFeedback] = useState('');

  if (!nextSession) return null;

  const meta = SESSION_TYPES[nextSession.type] || SESSION_TYPES.practice;
  const countdown = getCountdownLabel(getSessionStartDate(nextSession));

  async function handleToggleReminder() {
    const res = await toggleBrowserReminders(!enabled);
    if (res.ok) {
      setEnabled(res.enabled);
      setFeedback(res.enabled ? 'Browser alerts active (60 min before start).' : 'Browser alerts paused.');
    } else {
      setFeedback(res.reason);
    }
    setTimeout(() => setFeedback(''), 4000);
  }

  async function handleShareWhatsApp() {
    const text = buildWhatsAppReminderText(nextSession);
    if (navigator.share) {
      try {
        await navigator.share({ title: nextSession.title, text });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await navigator.clipboard?.writeText(text);
    setFeedback('Reminder message copied! Paste it into your Kabaddi WhatsApp group.');
    setTimeout(() => setFeedback(''), 3500);
  }

  return (
    <div className="reminder-banner">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
          <span className="badge badge-amber">{countdown}</span>
        </div>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{nextSession.title}</div>
        <div style={{ fontSize: 13, color: 'var(--text-soft)', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <span>{formatDateTime(nextSession.date, nextSession.startTime)}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={14} /> {nextSession.location || 'Main Ground'}
          </span>
        </div>
        {feedback && <div style={{ fontSize: 12, color: '#fde68a' }}>{feedback}</div>}
      </div>

      <div className="row-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleToggleReminder}>
          {enabled ? <BellRing size={15} color="#34d399" /> : <Bell size={15} />}
          {enabled ? 'Alerts On' : 'Remind Me'}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadSessionIcs(nextSession)}>
          <CalendarPlus size={15} /> Calendar
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleShareWhatsApp}>
          <Share2 size={15} /> Share
        </button>
      </div>
    </div>
  );
}
