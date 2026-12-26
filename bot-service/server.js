const http = require('node:http');
const { buildBroadcastMessages } = require('./formatter');
const {
  getNextScheduledLabel,
  getZonedNow,
  isScheduleDue,
  loadScheduleState,
  removeSessionJob,
  renderScheduledMessage,
  saveScheduleState,
  updateSessionJobResult,
  upsertSessionJob,
} = require('./scheduler');

function cleanEnv(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '').trim();
}

const PORT = Number(process.env.PORT || 4000);
const FIREBASE_PROJECT_ID = cleanEnv(
  process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || ''
);

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function decodeJwtPayload(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Cryptographically verifies the Firebase ID token by querying the caller's own
 * Firestore users/{uid} document using the Bearer token.
 * When requireStaff=true, ensures role === 'admin' | 'coach'.
 */
async function verifyFirebaseAuth(req, { requireStaff = true } = {}) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }

  const jwt = decodeJwtPayload(token);
  const uid = jwt?.user_id || jwt?.sub;
  if (!uid) {
    return { ok: false, status: 401, error: 'Invalid Firebase ID token.' };
  }

  if (!FIREBASE_PROJECT_ID) {
    return {
      ok: false,
      status: 500,
      error: 'FIREBASE_PROJECT_ID (or VITE_FIREBASE_PROJECT_ID) is not configured on bot-service.',
    };
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    return { ok: false, status: 401, error: 'Firebase token verification failed.' };
  }

  const doc = await res.json();
  const role = doc?.fields?.role?.stringValue || 'player';
  if (requireStaff && role !== 'admin' && role !== 'coach') {
    return { ok: false, status: 403, error: 'Only Team Admins and Coaches can trigger team broadcasts.' };
  }

  return {
    ok: true,
    uid,
    role,
    displayName: doc?.fields?.displayName?.stringValue || 'Player',
  };
}

function getEnvDefaults() {
  return {
    gemini: {
      apiKey: cleanEnv(process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || ''),
      model: cleanEnv(process.env.GEMINI_MODEL || process.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite'),
    },
    telegram: {
      configured: Boolean(cleanEnv(process.env.TELEGRAM_BOT_TOKEN) && cleanEnv(process.env.TELEGRAM_CHAT_ID)),
      botToken: cleanEnv(process.env.TELEGRAM_BOT_TOKEN),
      chatId: cleanEnv(process.env.TELEGRAM_CHAT_ID),
      threadId: cleanEnv(process.env.TELEGRAM_THREAD_ID),
    },
    whatsapp: {
      mode: cleanEnv(process.env.WHATSAPP_MODE) || 'webhook', // 'webhook' | 'meta-cloud'
      webhookConfigured: Boolean(cleanEnv(process.env.WHATSAPP_WEBHOOK_URL)),
      webhookUrl: cleanEnv(process.env.WHATSAPP_WEBHOOK_URL),
      webhookFormat: cleanEnv(process.env.WHATSAPP_WEBHOOK_FORMAT) || 'generic', // 'generic' | 'evolution' | 'green-api' | 'ultramsg'
      webhookToken: cleanEnv(process.env.WHATSAPP_WEBHOOK_TOKEN),
      groupId: cleanEnv(process.env.WHATSAPP_GROUP_ID),
      metaConfigured: Boolean(cleanEnv(process.env.WHATSAPP_CLOUD_TOKEN) && cleanEnv(process.env.WHATSAPP_PHONE_NUMBER_ID)),
      cloudToken: cleanEnv(process.env.WHATSAPP_CLOUD_TOKEN),
      phoneNumberId: cleanEnv(process.env.WHATSAPP_PHONE_NUMBER_ID),
      recipients: cleanEnv(process.env.WHATSAPP_RECIPIENTS)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    },
  };
}

async function discoverFlashModel(key) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const models = (data.models || []).filter(
      (m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent')
    );
    const preferred =
      models.find((m) => /gemini-3.*flash-lite/i.test(m.name)) ||
      models.find((m) => /gemini-3.*flash/i.test(m.name)) ||
      models.find((m) => /flash/i.test(m.name)) ||
      models[0];
    return preferred ? preferred.name.replace(/^models\//, '') : null;
  } catch {
    return null;
  }
}

/**
 * Calls Gemini via Google AI Studio (generativelanguage.googleapis.com) first,
 * supporting both AQ.* and AIza* keys, with automatic model fallback and live model discovery.
 */
async function callGeminiServer({ apiKey, model, prompt }) {
  const key = cleanEnv(apiKey);
  if (!key) {
    return { ok: false, status: 400, error: 'Missing Gemini API key.' };
  }

  // Upgrade deprecated 2.x default automatically so existing localStorage/env configs keep working
  const requested = cleanEnv(model);
  const normalizedRequested = /^gemini-2\./i.test(requested) ? 'gemini-3.5-flash-lite' : requested;

  const candidateModels = [
    ...new Set(
      [
        normalizedRequested,
        'gemini-3.5-flash-lite',
        'gemini-flash-latest',
        'gemini-3.8-flash',
        'gemini-3.6-flash',
        'gemini-3.5-flash',
      ].filter(Boolean)
    ),
  ];

  const payload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.6,
      responseMimeType: 'application/json',
    },
  };

  const errors = [];

  async function tryAiStudioModel(m) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      m
    )}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('\n')
          .trim() || '';
      if (text) return { ok: true, model: m, provider: 'ai-studio', rawText: text };
      return { ok: false, status: 502, msg: 'Empty response' };
    }
    return { ok: false, status: res.status, msg: data?.error?.message || `HTTP ${res.status}` };
  }

  for (const m of candidateModels) {
    try {
      const attempt = await tryAiStudioModel(m);
      if (attempt.ok) return attempt;
      errors.push(`${m}: ${attempt.msg}`);
      // Stop immediately only on invalid/unauthorized key (401/403)
      if (attempt.status === 401 || attempt.status === 403) {
        break;
      }
    } catch (err) {
      errors.push(`${m}: ${err.message}`);
      break;
    }
  }

  // Last-resort auto-discovery: query available models for this key and try the best active Flash model
  const discovered = await discoverFlashModel(key);
  if (discovered && !candidateModels.includes(discovered)) {
    try {
      const attempt = await tryAiStudioModel(discovered);
      if (attempt.ok) return attempt;
      errors.push(`${discovered}: ${attempt.msg}`);
    } catch (err) {
      errors.push(`${discovered}: ${err.message}`);
    }
  }

  return {
    ok: false,
    status: 502,
    error: `Gemini API error: ${errors.slice(0, 2).join(' | ')}`,
  };
}

async function sendTelegram({ botToken, chatId, threadId, htmlMessage }) {
  if (!botToken || !chatId) {
    return { ok: false, skipped: true, detail: 'Telegram Bot Token or Group Chat ID not configured.' };
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
  const body = {
    chat_id: chatId,
    text: htmlMessage,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (threadId && String(threadId).trim()) {
    body.message_thread_id = Number(threadId);
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      detail: data.description || `Telegram HTTP ${res.status}`,
    };
  }

  return {
    ok: true,
    messageId: data.result?.message_id || null,
    detail: `Delivered to Telegram chat ${chatId}`,
  };
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^0-9]/g, '');
}

async function sendWhatsAppWebhook({ webhookUrl, webhookFormat, webhookToken, groupId, textMessage, eventPayload }) {
  let targetUrl = cleanEnv(webhookUrl);
  if (!targetUrl) {
    return { ok: false, skipped: true, detail: 'WhatsApp Group Webhook URL is not configured.' };
  }

  // Green-API helper: normalize accidental /getChats/ or /lastIncomingMessages/ to /sendMessage/
  if (webhookFormat === 'green-api') {
    targetUrl = targetUrl.replace(/\/(getChats|lastIncomingMessages|getContacts)\//i, '/sendMessage/');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (webhookToken && webhookFormat !== 'green-api') {
    if (webhookFormat === 'evolution') {
      headers.apikey = webhookToken;
    } else if (webhookFormat !== 'ultramsg') {
      headers.Authorization = `Bearer ${webhookToken}`;
    }
  }

  let body;
  if (webhookFormat === 'evolution') {
    // Evolution API: POST /message/sendText/{instance}
    body = {
      number: groupId,
      text: textMessage,
    };
  } else if (webhookFormat === 'green-api') {
    // Green-API: POST /waInstance{id}/sendMessage/{token}
    body = {
      chatId: groupId,
      message: textMessage,
    };
  } else if (webhookFormat === 'ultramsg') {
    // UltraMsg: POST /{instance}/messages/chat
    body = {
      token: webhookToken,
      to: groupId,
      body: textMessage,
    };
  } else {
    // Generic webhook (n8n, Make, Zapier, WPPConnect, custom Node bridge)
    body = {
      event: eventPayload.eventType,
      teamName: eventPayload.teamName,
      groupId: groupId || undefined,
      chatId: groupId || undefined,
      text: textMessage,
      message: textMessage,
      data: eventPayload.data,
    };
  }

  const res = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const rawResp = await res.text().catch(() => '');
  if (!res.ok) {
    return {
      ok: false,
      detail: `WhatsApp webhook HTTP ${res.status}: ${rawResp.slice(0, 180)}`,
    };
  }

  return {
    ok: true,
    detail: `Delivered via WhatsApp ${webhookFormat} webhook`,
  };
}

async function sendWhatsAppMetaCloud({ cloudToken, phoneNumberId, recipients, textMessage }) {
  if (!cloudToken || !phoneNumberId) {
    return { ok: false, skipped: true, detail: 'Meta WhatsApp Cloud Token or Phone Number ID not configured.' };
  }

  const cleanList = [...new Set((recipients || []).map(normalizePhone).filter((p) => p.length >= 10))];
  if (cleanList.length === 0) {
    return {
      ok: false,
      skipped: true,
      detail: 'No recipient phone numbers found (add numbers in Bot Settings or player profiles).',
    };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
  let sentCount = 0;
  const failures = [];

  for (const to of cleanList) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cloudToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: false, body: textMessage },
      }),
    });

    if (res.ok) {
      sentCount += 1;
    } else {
      const err = await res.json().catch(() => ({}));
      failures.push(`${to}: ${err?.error?.message || `HTTP ${res.status}`}`);
    }
  }

  if (sentCount === 0) {
    return { ok: false, detail: `Meta Cloud API failed: ${failures.slice(0, 2).join('; ')}` };
  }

  return {
    ok: failures.length === 0,
    partial: failures.length > 0,
    sentCount,
    totalRecipients: cleanList.length,
    detail:
      failures.length === 0
        ? `Sent to ${sentCount}/${cleanList.length} player WhatsApp numbers`
        : `Sent to ${sentCount}/${cleanList.length} (${failures[0]})`,
  };
}

async function dispatchBroadcast({ eventType, teamName, appUrl, data, customMessage, channelConfig }) {
  const env = getEnvDefaults();
  const cfg = channelConfig || {};

  // Auto-enable channel if env credentials exist and explicit toggle wasn't set to false
  const telegramEnabled =
    typeof cfg.telegramEnabled === 'boolean' ? cfg.telegramEnabled : env.telegram.configured;
  const whatsappEnabled =
    typeof cfg.whatsappEnabled === 'boolean'
      ? cfg.whatsappEnabled
      : env.whatsapp.webhookConfigured || env.whatsapp.metaConfigured;

  const { telegramHtml, whatsappText } = buildBroadcastMessages({
    eventType: eventType || 'practice',
    teamName: teamName || process.env.VITE_TEAM_NAME || 'Kabaddi Squad',
    appUrl: appUrl || '',
    data: data || {},
    customMessage: customMessage || '',
  });

  const results = {};

  if (telegramEnabled) {
    const botToken = cleanEnv(cfg.telegramBotToken) || env.telegram.botToken;
    const chatId = cleanEnv(cfg.telegramChatId) || env.telegram.chatId;
    const threadId = cleanEnv(cfg.telegramThreadId) || env.telegram.threadId;
    results.telegram = await sendTelegram({
      botToken,
      chatId,
      threadId,
      htmlMessage: telegramHtml,
    });
  } else {
    results.telegram = { ok: false, skipped: true, detail: 'Telegram channel disabled' };
  }

  if (whatsappEnabled) {
    const mode = cfg.whatsappMode || env.whatsapp.mode || 'webhook';
    if (mode === 'meta-cloud') {
      const cloudToken = cleanEnv(cfg.whatsappCloudToken) || env.whatsapp.cloudToken;
      const phoneNumberId = cleanEnv(cfg.whatsappPhoneNumberId) || env.whatsapp.phoneNumberId;
      const mergedRecipients = [
        ...env.whatsapp.recipients,
        ...(Array.isArray(cfg.whatsappRecipients) ? cfg.whatsappRecipients : []),
      ];
      results.whatsapp = await sendWhatsAppMetaCloud({
        cloudToken,
        phoneNumberId,
        recipients: mergedRecipients,
        textMessage: whatsappText,
      });
    } else {
      const webhookUrl = cleanEnv(cfg.whatsappWebhookUrl) || env.whatsapp.webhookUrl;
      const webhookFormat = cfg.whatsappWebhookFormat || env.whatsapp.webhookFormat || 'generic';
      const webhookToken = cleanEnv(cfg.whatsappWebhookToken) || env.whatsapp.webhookToken;
      const groupId = cleanEnv(cfg.whatsappGroupId) || env.whatsapp.groupId;
      results.whatsapp = await sendWhatsAppWebhook({
        webhookUrl,
        webhookFormat,
        webhookToken,
        groupId,
        textMessage: whatsappText,
        eventPayload: { eventType, teamName, data },
      });
    }
  } else {
    results.whatsapp = { ok: false, skipped: true, detail: 'WhatsApp channel disabled' };
  }

  const anySuccess = Boolean(results.telegram?.ok || results.whatsapp?.ok);
  return {
    ok: anySuccess,
    results,
    previewText: whatsappText,
  };
}

let schedulerRunning = false;

async function checkAndRunScheduledReminder() {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    const state = loadScheduleState();

    // 1. General weekly practice reminder (default Mon & Wed)
    const check = isScheduleDue(state);
    if (check.due) {
      const messageText = renderScheduledMessage(state.message, check.zoned);
      console.log(
        `[scheduler] Firing automatic ${check.zoned.dayName} practice reminder (${check.zoned.dateStr} ${check.zoned.timeStr} ${check.zoned.timezone})...`
      );

      const outcome = await dispatchBroadcast({
        eventType: 'reminder',
        teamName: process.env.VITE_TEAM_NAME || 'Kabaddi Squad',
        customMessage: messageText,
        channelConfig: state.channelConfig || {},
      });

      saveScheduleState({
        lastSentDate: outcome.ok ? check.zoned.dateStr : state.lastSentDate,
        lastSentResult: {
          at: new Date().toISOString(),
          day: check.zoned.dayName,
          ok: outcome.ok,
          telegram: outcome.results?.telegram?.detail || '',
          whatsapp: outcome.results?.whatsapp?.detail || '',
        },
      });
      console.log('[scheduler] Weekly reminder result:', JSON.stringify(outcome.results));
    }

    // 2. Per-session recurring weekly broadcasts (e.g., Mat Practice every Tue & Thu)
    const jobs = Array.isArray(state.sessionJobs) ? state.sessionJobs : [];
    for (const job of jobs) {
      const jobCheck = isScheduleDue(job);
      if (!jobCheck.due) continue;

      const msgText = renderScheduledMessage(job.message, jobCheck.zoned);
      if (!msgText) continue;

      console.log(
        `[scheduler] Firing weekly session broadcast "${job.title}" (${jobCheck.zoned.dayName} ${jobCheck.zoned.dateStr} ${jobCheck.zoned.timeStr})...`
      );

      const outcome = await dispatchBroadcast({
        eventType: job.type || 'practice',
        teamName: process.env.VITE_TEAM_NAME || 'Kabaddi Squad',
        customMessage: msgText,
        channelConfig: state.channelConfig || {},
      });

      updateSessionJobResult(job.sessionId, {
        lastSentDate: outcome.ok ? jobCheck.zoned.dateStr : job.lastSentDate,
        lastSentResult: {
          at: new Date().toISOString(),
          day: jobCheck.zoned.dayName,
          ok: outcome.ok,
          telegram: outcome.results?.telegram?.detail || '',
          whatsapp: outcome.results?.whatsapp?.detail || '',
        },
      });
      console.log(`[scheduler] Session job "${job.title}" result:`, JSON.stringify(outcome.results));
    }
  } catch (err) {
    console.error('[scheduler] Unexpected error:', err.message);
  } finally {
    schedulerRunning = false;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/api/broadcast/health') {
    const env = getEnvDefaults();
    const sched = loadScheduleState();
    return sendJson(res, 200, {
      ok: true,
      service: 'kabaddi-bot-service',
      firebaseProjectConfigured: Boolean(FIREBASE_PROJECT_ID),
      geminiConfigured: Boolean(env.gemini.apiKey),
      envChannels: {
        telegram: env.telegram.configured,
        whatsappWebhook: env.whatsapp.webhookConfigured,
        whatsappMetaCloud: env.whatsapp.metaConfigured,
      },
      weeklySchedule: {
        enabled: sched.enabled,
        days: sched.days,
        time: sched.time,
        timezone: sched.timezone,
        nextRun: getNextScheduledLabel(sched),
        lastSentDate: sched.lastSentDate || null,
        lastSentResult: sched.lastSentResult || null,
      },
    });
  }

  if (req.method === 'GET' && url.pathname === '/api/schedule/status') {
    const sched = loadScheduleState();
    return sendJson(res, 200, {
      ok: true,
      schedule: {
        enabled: sched.enabled,
        days: sched.days,
        time: sched.time,
        timezone: sched.timezone,
        message: sched.message,
        nextRun: getNextScheduledLabel(sched),
        lastSentDate: sched.lastSentDate || null,
        lastSentResult: sched.lastSentResult || null,
      },
      sessionJobs: (sched.sessionJobs || []).map((j) => ({
        ...j,
        nextRun: getNextScheduledLabel(j),
      })),
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/schedule/session-job') {
    try {
      const authResult = await verifyFirebaseAuth(req, { requireStaff: true });
      if (!authResult.ok) {
        return sendJson(res, authResult.status, { ok: false, error: authResult.error });
      }

      const body = await readJsonBody(req);
      if (!body.sessionId) {
        return sendJson(res, 400, { ok: false, error: 'sessionId is required.' });
      }

      if (body.channelConfig && typeof body.channelConfig === 'object') {
        saveScheduleState({ channelConfig: body.channelConfig });
      }

      if (body.remove) {
        removeSessionJob(body.sessionId);
        return sendJson(res, 200, { ok: true, removed: true });
      }

      const savedJob = upsertSessionJob(body);
      return sendJson(res, 200, {
        ok: true,
        job: {
          ...savedJob,
          nextRun: getNextScheduledLabel(savedJob),
        },
      });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err?.message || 'Could not save session weekly job' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/schedule/config') {
    try {
      const authResult = await verifyFirebaseAuth(req, { requireStaff: true });
      if (!authResult.ok) {
        return sendJson(res, authResult.status, { ok: false, error: authResult.error });
      }

      const body = await readJsonBody(req);
      const updates = {};
      if (typeof body.enabled === 'boolean') updates.enabled = body.enabled;
      if (Array.isArray(body.days)) updates.days = body.days.map(Number).filter((d) => d >= 0 && d <= 6);
      if (typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)) updates.time = body.time;
      if (typeof body.timezone === 'string' && body.timezone.trim()) updates.timezone = body.timezone.trim();
      if (typeof body.message === 'string') updates.message = body.message;
      if (body.channelConfig && typeof body.channelConfig === 'object') {
        updates.channelConfig = body.channelConfig;
      }

      const saved = saveScheduleState(updates);
      return sendJson(res, 200, {
        ok: true,
        schedule: {
          enabled: saved.enabled,
          days: saved.days,
          time: saved.time,
          timezone: saved.timezone,
          message: saved.message,
          nextRun: getNextScheduledLabel(saved),
          lastSentDate: saved.lastSentDate || null,
          lastSentResult: saved.lastSentResult || null,
        },
      });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err?.message || 'Could not save schedule' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/schedule/test') {
    try {
      const authResult = await verifyFirebaseAuth(req, { requireStaff: true });
      if (!authResult.ok) {
        return sendJson(res, authResult.status, { ok: false, error: authResult.error });
      }

      const body = await readJsonBody(req);
      const state = loadScheduleState();
      const tz = body.timezone || state.timezone;
      const zoned = getZonedNow(tz);
      const messageText = renderScheduledMessage(body.message || state.message, zoned);
      const outcome = await dispatchBroadcast({
        eventType: 'reminder',
        teamName: process.env.VITE_TEAM_NAME || 'Kabaddi Squad',
        customMessage: messageText,
        channelConfig: body.channelConfig || state.channelConfig || {},
      });

      return sendJson(res, 200, outcome);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err?.message || 'Test reminder failed' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/ai/generate') {
    try {
      const authResult = await verifyFirebaseAuth(req, { requireStaff: false });
      if (!authResult.ok) {
        return sendJson(res, authResult.status, { ok: false, error: authResult.error });
      }

      const body = await readJsonBody(req);
      const env = getEnvDefaults();
      const apiKey = cleanEnv(body.apiKey) || env.gemini.apiKey;
      const model = cleanEnv(body.model) || env.gemini.model;
      const prompt = String(body.prompt || '').trim();

      if (!prompt) {
        return sendJson(res, 400, { ok: false, error: 'Prompt is required.' });
      }

      const aiRes = await callGeminiServer({ apiKey, model, prompt });
      if (!aiRes.ok) {
        return sendJson(res, aiRes.status || 502, { ok: false, error: aiRes.error });
      }
      return sendJson(res, 200, aiRes);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err?.message || 'AI proxy error' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/broadcast/send') {
    try {
      const authResult = await verifyFirebaseAuth(req, { requireStaff: true });
      if (!authResult.ok) {
        return sendJson(res, authResult.status, { ok: false, error: authResult.error });
      }

      const body = await readJsonBody(req);
      const outcome = await dispatchBroadcast({
        eventType: body.eventType || 'practice',
        teamName: body.teamName || process.env.VITE_TEAM_NAME || 'Kabaddi Squad',
        appUrl: body.appUrl || '',
        data: body.data || {},
        customMessage: body.customMessage || '',
        channelConfig: body.channelConfig || {},
      });

      return sendJson(res, 200, outcome);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        error: err?.message || 'Broadcast service error',
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  const sched = loadScheduleState();
  console.log(`[kabaddi-bot-service] listening on :${PORT}`);
  console.log(`[scheduler] weekly auto-reminder next run: ${getNextScheduledLabel(sched)}`);
  // Check every 30 seconds for scheduled Mon/Wed practice reminders
  setInterval(checkAndRunScheduledReminder, 30 * 1000);
  setTimeout(checkAndRunScheduledReminder, 5 * 1000);
});
