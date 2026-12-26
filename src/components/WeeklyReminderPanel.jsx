import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, RefreshCw, Send } from 'lucide-react';
import { DEFAULT_MESSAGING_CONFIG, saveMessagingConfig } from '../services/db';
import {
  getWeeklyScheduleStatus,
  sendWeeklyScheduleTest,
  syncWeeklyScheduleConfig,
} from '../services/broadcast';

const DAY_PILLS = [
  { id: 0, short: 'Sun' },
  { id: 1, short: 'Mon' },
  { id: 2, short: 'Tue' },
  { id: 3, short: 'Wed' },
  { id: 4, short: 'Thu' },
  { id: 5, short: 'Fri' },
  { id: 6, short: 'Sat' },
];

const TIMEZONES = [
  'Asia/Colombo',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'UTC',
];

export default function WeeklyReminderPanel({ user, users, messagingConfig }) {
  const defaultWeekly = DEFAULT_MESSAGING_CONFIG.weeklyReminder;
  const [form, setForm] = useState({
    ...defaultWeekly,
    ...(messagingConfig?.weeklyReminder || {}),
  });
  const [serverStatus, setServerStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { tone, text }

  useEffect(() => {
    if (messagingConfig?.weeklyReminder) {
      setForm({
        ...defaultWeekly,
        ...messagingConfig.weeklyReminder,
      });
    }
  }, [messagingConfig]);

  async function refreshStatus() {
    const res = await getWeeklyScheduleStatus();
    if (res.ok && res.schedule) {
      setServerStatus(res.schedule);
    }
  }

  useEffect(() => {
    refreshStatus();
  }, []);

  function toggleDay(dayId) {
    setForm((prev) => {
      const exists = prev.days.includes(dayId);
      const nextDays = exists
        ? prev.days.filter((d) => d !== dayId)
        : [...prev.days, dayId].sort((a, b) => a - b);
      return { ...prev, days: nextDays };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const nextConfig = {
        ...(messagingConfig || DEFAULT_MESSAGING_CONFIG),
        weeklyReminder: form,
      };
      await saveMessagingConfig(nextConfig, user.uid);
      const syncRes = await syncWeeklyScheduleConfig({
        weeklyReminder: form,
        messagingConfig: nextConfig,
        users,
        firebaseUser: user,
      });

      if (syncRes.ok && syncRes.schedule) {
        setServerStatus(syncRes.schedule);
        setFeedback({
          tone: 'success',
          text: `Weekly auto-reminder saved! Next scheduled send: ${syncRes.schedule.nextRun}`,
        });
      } else {
        setFeedback({
          tone: 'warn',
          text: `Saved to Firebase, but Docker scheduler returned: ${syncRes.error || 'rebuild bot container with docker compose up --build'}`,
        });
      }
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message || 'Could not save weekly schedule.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestNow() {
    setTesting(true);
    setFeedback(null);
    try {
      const nextConfig = {
        ...(messagingConfig || DEFAULT_MESSAGING_CONFIG),
        weeklyReminder: form,
      };
      const res = await sendWeeklyScheduleTest({
        weeklyReminder: form,
        messagingConfig: nextConfig,
        users,
        firebaseUser: user,
      });
      if (res.ok) {
        const channels = [];
        if (res.results?.telegram?.ok) channels.push('Telegram');
        if (res.results?.whatsapp?.ok) channels.push('WhatsApp');
        setFeedback({
          tone: 'success',
          text: `Reminder sent to ${channels.join(' & ')} group right now!`,
        });
      } else {
        const detail = [res.error, res.results?.whatsapp?.detail, res.results?.telegram?.detail]
          .filter(Boolean)
          .join(' | ');
        setFeedback({ tone: 'error', text: `Send failed: ${detail}` });
      }
    } catch (err) {
      setFeedback({ tone: 'error', text: err.message || 'Send failed.' });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <div>
          <h2 className="section-title">
            <BellRing size={18} color="#10b981" /> Automatic Weekly Practice Reminder (Mon & Wed → Tue & Thu Practice)
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Runs automatically inside the Docker <code className="mono">bot</code> container — sends your reminder to the
            team WhatsApp / Telegram group even when no browser is open.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={refreshStatus}>
          <RefreshCw size={14} /> Refresh Status
        </button>
      </div>

      {serverStatus && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          <span className={`badge ${serverStatus.enabled ? 'badge-emerald' : 'badge-muted'}`}>
            <CheckCircle2 size={13} /> {serverStatus.enabled ? 'Background Scheduler Active' : 'Scheduler Paused'}
          </span>
          <span className="badge badge-blue">
            <Clock size={13} /> Next Auto-Send: {serverStatus.nextRun}
          </span>
          {serverStatus.lastSentDate && (
            <span className="badge badge-amber">Last Sent: {serverStatus.lastSentDate}</span>
          )}
        </div>
      )}

      {feedback && (
        <div className={`alert alert-${feedback.tone}`} style={{ marginBottom: 14 }}>
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSave} className="form-grid">
        <label
          className="card-subtle"
          style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 14 }}
        >
          <input
            type="checkbox"
            checked={Boolean(form.enabled)}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          />
          <strong>Enable Automatic Weekly Group Reminders</strong>
        </label>

        <div className="field">
          <label>Send Automatically On (Default: Monday & Wednesday for Tuesday & Thursday practice)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {DAY_PILLS.map((d) => {
              const active = form.days.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleDay(d.id)}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <label>Send Time (24h local time)</label>
            <input
              className="input"
              type="time"
              required
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Timezone</label>
            <select
              className="select"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>
            Reminder Message (Edit freely — optional <code className="mono">{'{tomorrow}'}</code> becomes Tuesday on
            Monday & Thursday on Wednesday)
          </label>
          <textarea
            className="textarea"
            style={{ minHeight: 140, lineHeight: 1.55 }}
            required
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
          />
        </div>

        <div className="row-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Weekly Auto-Schedule'}
          </button>
          <button type="button" className="btn btn-emerald" onClick={handleTestNow} disabled={testing}>
            <Send size={15} /> {testing ? 'Sending...' : 'Send Reminder Now (Test)'}
          </button>
        </div>
      </form>
    </section>
  );
}
