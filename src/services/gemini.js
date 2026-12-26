import { getBmiInfo, getHealthyWeightRange, getKabaddiWeightBracket } from '../utils/metrics';

const LOCAL_KEY_STORAGE = 'kabaddi_gemini_api_key';
const LOCAL_MODEL_STORAGE = 'kabaddi_gemini_model';

export function getSavedGeminiConfig() {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY || '';
  const envModel = import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.5-flash';
  const localKey = typeof window !== 'undefined' ? window.localStorage.getItem(LOCAL_KEY_STORAGE) || '' : '';
  const localModel = typeof window !== 'undefined' ? window.localStorage.getItem(LOCAL_MODEL_STORAGE) || '' : '';

  return {
    apiKey: localKey || envKey,
    model: localModel || envModel,
    hasEnvKey: Boolean(envKey),
    hasLocalKey: Boolean(localKey),
  };
}

export function saveLocalGeminiConfig(apiKey, model) {
  if (typeof window === 'undefined') return;
  if (apiKey && apiKey.trim()) {
    window.localStorage.setItem(LOCAL_KEY_STORAGE, apiKey.trim());
  } else {
    window.localStorage.removeItem(LOCAL_KEY_STORAGE);
  }
  if (model && model.trim()) {
    window.localStorage.setItem(LOCAL_MODEL_STORAGE, model.trim());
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

export async function generatePerformanceCoaching(payload) {
  const { apiKey, model } = getSavedGeminiConfig();
  if (!apiKey) {
    throw new Error(
      'Missing Gemini API key. Add VITE_GEMINI_API_KEY in .env or enter your key in AI Coach settings.'
    );
  }

  const prompt = buildCoachingPrompt(payload);
  const candidateModels = [...new Set([model, 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'].filter(Boolean))];

  let lastError = null;
  let usedModel = candidateModels[0];
  let responseJson = null;

  for (const m of candidateModels) {
    usedModel = m;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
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

    if (res.ok) {
      responseJson = await res.json();
      break;
    }

    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `HTTP ${res.status}`;
    lastError = new Error(`Gemini API (${m}): ${msg}`);

    // Only retry next model on 404 / model-not-found; fail fast on invalid API key or quota
    if (res.status !== 404 && !msg.toLowerCase().includes('not found')) {
      throw lastError;
    }
  }

  if (!responseJson) {
    throw lastError || new Error('Unable to reach Gemini API.');
  }

  const rawText =
    responseJson?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('\n')
      .trim() || '';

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
    model: usedModel,
    goal: payload.goal || 'Overall Kabaddi performance & BMI optimization',
    ...parsed,
    rawText,
  };
}
