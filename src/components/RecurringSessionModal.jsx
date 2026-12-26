import React, { useEffect, useState } from 'react';
import { BellRing, RefreshCw, Send, X } from 'lucide-react';
import { buildRecurringSessionDraft } from '../services/broadcast';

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

function subtractMinutes(hhmm, mins = 30) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '05:00';
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h * 60 + m - mins + 24 * 60) % (24 * 60);
  const nh = String(Math.floor(total / 60)).padStart(2, '0');
  const nm = String(total % 60).padStart(2, '0');
  return `${nh}:${nm}`;
}

export default function RecurringSessionModal({
  open,
  onClose,
  session,
  appUrl = '',
  saving = false,
  testing = false,
  onSave,
  onTestNow,
}) {
  const [enabled, setEnabled] = useState(true);
  const [days, setDays] = useState([2, 4]); // Default: Tuesday & Thursday
  const [time, setTime] = useState('05:00');
  const [timezone, setTimezone] = useState('Asia/Colombo');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!open || !session) return;
    const existing = session.recurringBroadcast;
    const draft = buildRecurringSessionDraft(session, appUrl);
    setEnabled(existing ? Boolean(existing.enabled) : true);
    setDays(Array.isArray(existing?.days) && existing.days.length > 0 ? existing.days : [2, 4]);
    setTime(existing?.time || subtractMinutes(session.startTime, 30));
    setTimezone(existing?.timezone || 'Asia/Colombo');
    setMessage(existing?.message || session.customBroadcastMessage || draft);
  }, [open, session, appUrl]);

  if (!open || !session) return null;

  function toggleDay(dayId) {
    setDays((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [...prev, dayId].sort((a, b) => a - b)
    );
  }

  function handleResetDraft() {
    setMessage(buildRecurringSessionDraft(session, appUrl));
  }

  function currentPayload() {
    return {
      enabled,
      days,
      time,
      timezone,
      message: message.trim(),
    };
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <BellRing size={18} color="#10b981" /> Weekly Auto-Broadcast — {session.title}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Automatically broadcasts this Mat Practice / Gym message to your WhatsApp & Telegram group every week.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="form-grid" style={{ marginTop: 16 }}>
          <label
            className="card-subtle"
            style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}
          >
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <strong>Enable Weekly Auto-Broadcast for this session</strong>
          </label>

          <div className="field">
            <label>Repeat Every Week On (Default: Tue & Thu)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {DAY_PILLS.map((d) => {
                const active = days.includes(d.id);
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
              <label>Auto-Send Time (local)</label>
              <input
                className="input"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Timezone</label>
              <select
                className="select"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <label>
                Broadcast Message (<code className="mono">{'{today}'}</code> &amp;{' '}
                <code className="mono">{'{date}'}</code> auto-update each week)
              </label>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetDraft}>
                <RefreshCw size={13} /> Reset Draft
              </button>
            </div>
            <textarea
              className="textarea"
              style={{ minHeight: 160, lineHeight: 1.55 }}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>

        <div className="row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={testing || !message.trim()}
            onClick={() => onTestNow(currentPayload())}
          >
            <Send size={14} /> {testing ? 'Sending...' : 'Test Send Now'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || (enabled && days.length === 0)}
            onClick={() => onSave(currentPayload())}
          >
            {saving ? 'Saving...' : 'Save Weekly Auto-Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
