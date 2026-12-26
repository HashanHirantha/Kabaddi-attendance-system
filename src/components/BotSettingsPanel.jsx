import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  Send,
  Trash2,
  AlertCircle,
  Bell,
} from 'lucide-react';
import {
  DEFAULT_MESSAGING_CONFIG,
  deleteBroadcastLog,
  saveMessagingConfig,
} from '../services/db';
import {
  checkBotServiceHealth,
  sendTeamBroadcast,
  syncWeeklyScheduleConfig,
} from '../services/broadcast';

export default function BotSettingsPanel({
  user,
  profile,
  users,
  messagingConfig,
  broadcastLogs,
}) {
  const [form, setForm] = useState({ ...DEFAULT_MESSAGING_CONFIG, ...(messagingConfig || {}) });
  const [health, setHealth] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null); // { tone, text }

  useEffect(() => {
    if (messagingConfig) {
      setForm({ ...DEFAULT_MESSAGING_CONFIG, ...messagingConfig });
    }
  }, [messagingConfig]);

  async function refreshHealth() {
    const res = await checkBotServiceHealth();
    setHealth(res);
  }

  useEffect(() => {
    refreshHealth();
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await saveMessagingConfig(form, user.uid);
      // Also sync active WhatsApp/Telegram credentials to Docker's background Mon/Wed scheduler
      await syncWeeklyScheduleConfig({
        weeklyReminder: form.weeklyReminder,
        messagingConfig: form,
        users,
        firebaseUser: user,
      }).catch(() => {});
      setStatusMsg({ tone: 'success', text: 'Team Bot settings saved & synced to background auto-scheduler!' });
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message || 'Failed to save bot settings.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestBroadcast() {
    setTesting(true);
    setStatusMsg(null);
    try {
      await saveMessagingConfig(form, user.uid);
      const res = await sendTeamBroadcast({
        eventType: 'test',
        data: {
          title: 'Bot Connection Test',
          message:
            'Test broadcast from Kabaddi Squad Admin Hub. Practice dates, gym sessions, and Playing 7 match squads will auto-post here!',
        },
        users,
        config: form,
        firebaseUser: user,
        triggeredByName: profile?.displayName || 'Admin',
        manual: true,
      });

      if (res.ok) {
        const parts = [];
        if (res.results?.telegram && !res.results.telegram.skipped) {
          parts.push(`Telegram: ${res.results.telegram.detail}`);
        }
        if (res.results?.whatsapp && !res.results.whatsapp.skipped) {
          parts.push(`WhatsApp: ${res.results.whatsapp.detail}`);
        }
        setStatusMsg({ tone: 'success', text: `Test broadcast sent! ${parts.join(' | ')}` });
      } else {
        const tg = res.results?.telegram?.detail;
        const wa = res.results?.whatsapp?.detail;
        const details = [tg, wa, res.error].filter(Boolean).join(' | ');
        setStatusMsg({ tone: 'error', text: `Test broadcast failed: ${details}` });
      }
    } catch (err) {
      setStatusMsg({ tone: 'error', text: err.message || 'Could not reach bot relay service.' });
    } finally {
      setTesting(false);
    }
  }

  const rosterPhonesCount = users.filter((u) => (u.phone || '').trim()).length;

  return (
    <div className="list-stack" style={{ gap: 18 }}>
      {/* Service Health */}
      <section className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h2 className="section-title">
              <Send size={18} color="#10b981" /> WhatsApp & Telegram Auto-Broadcast Relay
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              Automatically posts newly created Mat Practices, Gym Slots, Playing 7 Match Squads, and Reminders to your
              team group chats.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={refreshHealth}>
            <RefreshCw size={14} /> Check Bot Status
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
          {health?.ok ? (
            <span className="badge badge-emerald">
              <CheckCircle2 size={13} /> Docker Bot Relay Online
            </span>
          ) : (
            <span className="badge badge-red">
              <AlertCircle size={13} /> {health?.error || 'Checking bot relay...'}
            </span>
          )}
          {health?.envChannels?.telegram && (
            <span className="badge badge-blue">Telegram .env Ready</span>
          )}
          {health?.envChannels?.whatsappWebhook && (
            <span className="badge badge-emerald">WhatsApp Webhook .env Ready</span>
          )}
          {health?.envChannels?.whatsappMetaCloud && (
            <span className="badge badge-emerald">WhatsApp Meta Cloud .env Ready</span>
          )}
        </div>
      </section>

      {statusMsg && <div className={`alert alert-${statusMsg.tone}`}>{statusMsg.text}</div>}

      <form onSubmit={handleSave} className="list-stack" style={{ gap: 18 }}>
        {/* Auto-broadcast event switches */}
        <section className="card">
          <h3 className="section-title" style={{ marginBottom: 12 }}>
            <Bell size={17} color="#f97316" /> Auto-Broadcast Triggers
          </h3>
          <div className="grid-2">
            {[
              { key: 'autoBroadcastPractice', label: 'Auto-broadcast new Mat Practice dates' },
              { key: 'autoBroadcastGym', label: 'Auto-broadcast new Gym & Conditioning slots' },
              { key: 'autoBroadcastMatch', label: 'Auto-broadcast Practice Matches & Playing 7 Squads' },
              { key: 'autoBroadcastReminder', label: 'Auto-broadcast Coach Reminders & Announcements' },
            ].map((item) => (
              <label
                key={item.key}
                className="card-subtle"
                style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <label>Public App Link included in Bot Messages (optional)</label>
            <input
              className="input"
              placeholder="e.g. https://kabaddi.yourclub.com (defaults to current site URL)"
              value={form.appUrl}
              onChange={(e) => setForm({ ...form, appUrl: e.target.value })}
            />
          </div>
        </section>

        {/* Telegram Group Bot */}
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 className="section-title">Telegram Team Group Bot</h3>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(form.telegramEnabled)}
                onChange={(e) => setForm({ ...form, telegramEnabled: e.target.checked })}
              />
              <strong>Enable Telegram</strong>
            </label>
          </div>

          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Create a bot via <strong>@BotFather</strong>, add it to your Kabaddi Telegram group as Admin, and enter your
            Group Chat ID (starts with <code className="mono">-100...</code>). Leave token/chat blank here if already set
            in server <code className="mono">.env</code>.
          </p>

          <div className="form-grid cols-3">
            <div className="field">
              <label>Bot Token (or set in .env)</label>
              <input
                className="input mono"
                type="password"
                placeholder={health?.envChannels?.telegram ? 'Using .env TELEGRAM_BOT_TOKEN' : '123456:ABC-DEF...'}
                value={form.telegramBotToken}
                onChange={(e) => setForm({ ...form, telegramBotToken: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Group Chat ID (or set in .env)</label>
              <input
                className="input mono"
                placeholder={health?.envChannels?.telegram ? 'Using .env TELEGRAM_CHAT_ID' : '-1001234567890'}
                value={form.telegramChatId}
                onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Topic Thread ID (optional)</label>
              <input
                className="input mono"
                placeholder="For forum groups only"
                value={form.telegramThreadId}
                onChange={(e) => setForm({ ...form, telegramThreadId: e.target.value })}
              />
            </div>
          </div>
        </section>

        {/* WhatsApp Integration */}
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 className="section-title">WhatsApp Team Group / Broadcast Bot</h3>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(form.whatsappEnabled)}
                onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })}
              />
              <strong>Enable WhatsApp</strong>
            </label>
          </div>

          <div className="field" style={{ marginBottom: 14 }}>
            <label>WhatsApp Delivery Provider</label>
            <select
              className="select"
              value={form.whatsappMode}
              onChange={(e) => setForm({ ...form, whatsappMode: e.target.value })}
            >
              <option value="webhook">
                WhatsApp Group Webhook (Evolution API, Green-API, UltraMsg, n8n, Make, Custom Bot)
              </option>
              <option value="meta-cloud">
                Official Meta WhatsApp Cloud API (Auto-DM every player’s WhatsApp number)
              </option>
            </select>
          </div>

          {form.whatsappMode === 'webhook' ? (
            <div className="form-grid cols-2">
              <div className="field">
                <label>Webhook Format</label>
                <select
                  className="select"
                  value={form.whatsappWebhookFormat}
                  onChange={(e) => setForm({ ...form, whatsappWebhookFormat: e.target.value })}
                >
                  <option value="generic">Generic JSON (n8n / Make / Zapier / Custom Bridge)</option>
                  <option value="evolution">Evolution API (/message/sendText/instance)</option>
                  <option value="green-api">Green-API (/waInstance.../sendMessage/...)</option>
                  <option value="ultramsg">UltraMsg (/instance.../messages/chat)</option>
                </select>
              </div>
              <div className="field">
                <label>WhatsApp Group ID (e.g. 120363...@g.us)</label>
                <input
                  className="input mono"
                  placeholder="120363042198765432@g.us"
                  value={form.whatsappGroupId}
                  onChange={(e) => setForm({ ...form, whatsappGroupId: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Webhook Endpoint URL (or set in .env)</label>
                <input
                  className="input mono"
                  placeholder={
                    health?.envChannels?.whatsappWebhook
                      ? 'Using .env WHATSAPP_WEBHOOK_URL'
                      : 'https://your-gateway/message/sendText/kabaddi'
                  }
                  value={form.whatsappWebhookUrl}
                  onChange={(e) => setForm({ ...form, whatsappWebhookUrl: e.target.value })}
                />
              </div>
              <div className="field">
                <label>API Key / Bearer Token (optional)</label>
                <input
                  className="input mono"
                  type="password"
                  placeholder="Leave blank if embedded in URL or .env"
                  value={form.whatsappWebhookToken}
                  onChange={(e) => setForm({ ...form, whatsappWebhookToken: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div className="form-grid">
              <div className="form-grid cols-2">
                <div className="field">
                  <label>Meta Phone Number ID (or set in .env)</label>
                  <input
                    className="input mono"
                    placeholder="e.g. 109876543210987"
                    value={form.whatsappPhoneNumberId}
                    onChange={(e) => setForm({ ...form, whatsappPhoneNumberId: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Meta Permanent Access Token (or set in .env)</label>
                  <input
                    className="input mono"
                    type="password"
                    placeholder="EAAG..."
                    value={form.whatsappCloudToken}
                    onChange={(e) => setForm({ ...form, whatsappCloudToken: e.target.value })}
                  />
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.includeRosterPhones)}
                  onChange={(e) => setForm({ ...form, includeRosterPhones: e.target.checked })}
                />
                <span>
                  Automatically include all roster player phone numbers ({rosterPhonesCount} saved in profiles)
                </span>
              </label>
              <div className="field">
                <label>Extra Recipient Numbers (comma-separated with country code, e.g. 919876543210)</label>
                <textarea
                  className="textarea mono"
                  placeholder="919876543210, 919811112222"
                  value={form.whatsappRecipientsText}
                  onChange={(e) => setForm({ ...form, whatsappRecipientsText: e.target.value })}
                />
              </div>
            </div>
          )}
        </section>

        <div className="row-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Bot Settings'}
          </button>
          <button type="button" className="btn btn-emerald" onClick={handleTestBroadcast} disabled={testing}>
            <Send size={15} /> {testing ? 'Sending Test...' : 'Save & Send Test Broadcast'}
          </button>
        </div>
      </form>

      {/* Broadcast Delivery Log */}
      <section className="card">
        <h3 className="section-title" style={{ marginBottom: 12 }}>
          Recent Broadcast Delivery Log ({broadcastLogs.length})
        </h3>
        {broadcastLogs.length === 0 ? (
          <div className="empty-state">
            No broadcasts sent yet. Enable Telegram or WhatsApp above and click <strong>Send Test Broadcast</strong>.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Telegram</th>
                  <th>WhatsApp</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {broadcastLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <strong>{log.title}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {log.eventType?.toUpperCase()} · by {log.triggeredByName}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${log.telegramOk ? 'badge-emerald' : 'badge-muted'}`}>
                        {log.telegramStatus}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${log.whatsappOk ? 'badge-emerald' : 'badge-muted'}`}>
                        {log.whatsappStatus}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => deleteBroadcastLog(log.id)}
                        aria-label="Delete broadcast log"
                      >
                        <Trash2 size={14} color="#f87171" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
