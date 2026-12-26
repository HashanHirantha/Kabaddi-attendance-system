import { getBmiInfo, getHealthyWeightRange, getKabaddiWeightBracket } from '../utils/metrics';

const LOCAL_KEY_STORAGE = 'kabaddi_gemini_api_key';
const LOCAL_MODEL_STORAGE = 'kabaddi_gemini_model';

function cleanStr(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function getSavedGeminiConfig() {
  const envKey = cleanStr(import.meta.env.VITE_GEMINI_API_KEY);
  const envModel = cleanStr(import.meta.env.VITE_GEMINI_MODEL) || 'gemini-2.5-flash';
  const localKey =
    typeof window !== 'undefined' ? cleanStr(window.localStorage.getItem(LOCAL_KEY_STORAGE)) : '';
  const localModel =
    typeof window !== 'undefined' ? cleanStr(window.localStorage.getItem(LOCAL_MODEL_STORAGE)) : '';

  return {
    apiKey: localKey || envKey,
    model: localModel || envModel,
    hasEnvKey: Boolean(envKey),
    hasLocalKey: Boolean(localKey),
  };
}

export function saveLocalGeminiConfig(apiKey, model) {
  if (typeof window === 'undefined') return;
  const cleanKey = cleanStr(apiKey);
  const cleanModel = cleanStr(model);
  if (cleanKey) {
    window.localStorage.setItem(LOCAL_KEY_STORAGE, cleanKey);
  } else {
    window.localStorage.removeItem(LOCAL_KEY_STORAGE);
  }
  if (cleanModel) {
    window.localStorage.setItem(LOCAL_MODEL_STORAGE, cleanModel);
  }
}

function buildCoachingPrompt({ profile, growthLogs, attendanceStats, recentGymLogs, goal }) {
  const bmiInfo = getBmiInfo(profile.bmi);
  const weightRange = getHealthyWeightRange(profile.heightCm);
  const weightBracket = getKabaddiWeightBracket(profile.weightKg);

  const recentGrowth = growthLogs.slice(-6).map((g) => ({
    date: g.date,
    weightKg: g.weightKg,
    bmi: g.bmi,
    bodyFatPct: g.bodyFatPct,
    sprint40mSec: g.sprint40mSec,
    verticalJumpCm: g.verticalJumpCm,
    plankSec: g.plankSec,
    squatKg: g.squatKg,
    benchKg: g.benchKg,
    raidRating: g.raidRating,
    tackleRating: g.tackleRating,
    staminaRating: g.staminaRating,
    notes: g.notes,
  }));

  const gymSummary = recentGymLogs.slice(0, 8).map((r) => ({
    date: r.sessionDate,
    focus: r.gymFocus || 'General',
    durationMin: r.gymDurationMin || null,
  }));

  return `You are an elite Pro Kabaddi strength, conditioning, and tactical performance coach.
Analyze this individual athlete's data and produce a deeply personalized, actionable 2-week Kabaddi performance growth plan.

ATHLETE PROFILE:
- Name: ${profile.displayName}
- Position: ${profile.position || 'All-Rounder'}
- Age: ${profile.age || 'Not provided'}
- Height: ${profile.heightCm ? `${profile.heightCm} cm` : 'Not provided'}
- Weight: ${profile.weightKg ? `${profile.weightKg} kg` : 'Not provided'} (Target: ${profile.targetWeightKg ? `${profile.targetWeightKg} kg` : 'Not set'})
- BMI: ${profile.bmi ?? 'Not provided'} (${bmiInfo.label})
- Healthy Athletic Weight Range for Height: ${weightRange ? `${weightRange.min}-${weightRange.max} kg` : 'Unknown'}
- Kabaddi Weight Category: ${weightBracket}

ATTENDANCE & CONSISTENCY:
- Overall attendance rate: ${attendanceStats.ratePct}% (${attendanceStats.totalAttended} sessions attended)
- Mat practices attended: ${attendanceStats.practiceAttended}
- Gym sessions attended: ${attendanceStats.gymAttended} (Gym rate: ${attendanceStats.gymRatePct}%)
- Practice matches played: ${attendanceStats.matchAttended}
- Recent active streak: ${attendanceStats.streak} sessions
- Recent gym focus logs: ${JSON.stringify(gymSummary)}

RECENT PERSONAL GROWTH METRICS (oldest to newest):
${JSON.stringify(recentGrowth, null, 2)}

ATHLETE'S CURRENT PRIORITY GOAL:
${goal || 'Improve overall Kabaddi match impact, explosiveness, stamina, and optimal BMI.'}

Return ONLY valid JSON matching this exact schema (no markdown code fences):
{
  "headline": "Short motivating headline (max 12 words)",
  "readinessScore": 78,
  "bmiAssessment": "2-3 sentences tailored to their BMI, weight bracket, and Kabaddi position.",
  "strengths": ["3 specific strengths based on their numbers/attendance"],
  "focusAreas": ["3 concrete weaknesses or bottlenecks to fix next"],
  "gymPlan": [
    {
      "day": "Day 1 - Lower Body & Explosiveness",
      "exercises": ["Box jumps 4x6", "Trap bar deadlift or Back squat 4x5", "Sled/Sprint starts 6x20m"]
    }
  ],
  "matDrills": [
    {
      "drill": "Drill name specific to their position",
      "prescription": "Sets/reps or duration",
      "purpose": "How it helps in matches"
    }
  ],
  "nutritionGuide": {
    "dailyTarget": "Short macro/calorie guidance tailored to their BMI & weight goal",
    "hydration": "Practical hydration & electrolyte tip for practice/match days",
    "prePostWorkout": "Simple affordable pre-practice and post-gym meal ideas"
  },
  "weeklyTargets": ["4 measurable targets for the next 7-14 days"],
  "coachNote": "Short 2-sentence encouraging closing note."
}`;
}

async function callViaDockerProxy({ firebaseUser, apiKey, model, prompt }) {
  if (!firebaseUser) return null;
  try {
    const idToken = await firebaseUser.getIdToken();
    const res = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ apiKey, model, prompt }),
    });

    // If proxy doesn't exist (e.g. static hosting without bot container), return null to try direct browser fetch
    if (res.status === 404 || res.status === 503) {
      return null;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `AI proxy HTTP ${res.status}`);
    }
    return data;
  } catch (err) {
    // Only fall back to direct fetch on network error; rethrow actual Gemini API errors from proxy
    if (err.message && err.message.toLowerCase().includes('gemini api')) {
      throw err;
    }
    return null;
  }
}

async function callDirectBrowser({ apiKey, model, prompt }) {
  const key = cleanStr(apiKey);
  if (!key) {
    throw new Error(
      'Missing Gemini API key. Add VITE_GEMINI_API_KEY in .env or enter your key in AI Coach settings.'
    );
  }

  const candidateModels = [
    ...new Set([model, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-latest'].filter(Boolean)),
  ];

  const endpoints = key.startsWith('AQ.')
    ? [
        (m) => `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`,
        (m) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`,
      ]
    : [
        (m) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`,
      ];

  const errors = [];

  for (const buildUrl of endpoints) {
    for (const m of candidateModels) {
      try {
        const res = await fetch(buildUrl(m), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.6,
              responseMimeType: 'application/json',
            },
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const rawText =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text || '')
              .join('\n')
              .trim() || '';
          if (rawText) {
            return { model: m, rawText };
          }
        } else {
          const msg = data?.error?.message || `HTTP ${res.status}`;
          errors.push(`${m}: ${msg}`);
          if (res.status === 400 || res.status === 401 || res.status === 403) break;
        }
      } catch (err) {
        errors.push(`${m}: ${err.message}`);
        break;
      }
    }
  }

  throw new Error(`Gemini API failed: ${errors.slice(0, 2).join(' | ') || 'Check API key and network.'}`);
}

export async function generatePerformanceCoaching(payload) {
  const { apiKey, model } = getSavedGeminiConfig();
  const prompt = buildCoachingPrompt(payload);

  // 1. Prefer Docker server-side proxy (zero CORS, supports Vertex AI Express AQ.* & AI Studio keys + server .env)
  let result = await callViaDockerProxy({
    firebaseUser: payload.firebaseUser,
    apiKey,
    model,
    prompt,
  });

  // 2. Fallback to direct browser call when running without the Docker backend
  if (!result) {
    result = await callDirectBrowser({ apiKey, model, prompt });
  }

  const rawText = result.rawText || '';
  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  let parsed = null;
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch {
    parsed = {
      headline: 'Personalized Kabaddi Coaching Plan',
      readinessScore: 75,
      bmiAssessment: rawText,
      strengths: [],
      focusAreas: [],
      gymPlan: [],
      matDrills: [],
      nutritionGuide: null,
      weeklyTargets: [],
      coachNote: '',
    };
  }

  return {
    model: result.model || model,
    goal: payload.goal || 'Overall Kabaddi performance & BMI optimization',
    ...parsed,
    rawText,
  };
}
