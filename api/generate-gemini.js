import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Same 60s ceiling as api/server.js — Gemini 2.5 Pro generations run 30-60s.
export const config = { maxDuration: 60 };

/* ============ SKILL-DIETEX.md loader ============ */
// server.js reads this at module top-level because it lives beside the file.
// This function sits in api/, so the skill is one level up. Resolved lazily and
// cached so a cold start with a missing file fails with a clear 500 rather than
// an opaque module-evaluation crash.
let _skillText = null;
function loadSkill() {
  if (_skillText !== null) return _skillText;
  const candidates = [
    path.join(__dirname, '..', 'SKILL-DIETEX.md'), // repo layout / real deploy
    path.join(__dirname, 'SKILL-DIETEX.md'),       // if includeFiles flattens it
    path.join(process.cwd(), 'SKILL-DIETEX.md'),   // vercel dev cwd
  ];
  for (const p of candidates) {
    try {
      _skillText = fs.readFileSync(p, 'utf8');
      return _skillText;
    } catch { /* try next */ }
  }
  throw new Error('SKILL-DIETEX.md not found (looked in: ' + candidates.join(', ') + ')');
}

// Floating alias: tracks the current stable Pro model so a pinned version
// being retired can't 404 this endpoint (as gemini-2.5-pro did).
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';

/* ============ Access password gate ============ */
// Mirrors server.js: sc_auth cookie holds sha256(ACCESS_PASSWORD).
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD || '';
const AUTH_TOKEN = ACCESS_PASSWORD
  ? crypto.createHash('sha256').update(ACCESS_PASSWORD).digest('hex')
  : '';

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

// Vercel's Node runtime populates req.cookies, but vercel dev and a plain
// Node handler may not — fall back to parsing the raw Cookie header.
function readAuthCookie(req) {
  if (req.cookies && req.cookies.sc_auth) return req.cookies.sc_auth;
  const header = req.headers && req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === 'sc_auth') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function isAuthed(req) {
  const c = readAuthCookie(req);
  return !!(c && AUTH_TOKEN && safeEqual(c, AUTH_TOKEN));
}

/* ============ Body parsing ============ */
// Vercel parses JSON bodies for us; this is the fallback for raw invocations.
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
}

/* ============ JSON repair helper ============ */
function repairJSON(str) {
  let open = 0;
  let inString = false;
  let escape = false;
  for (const ch of str) {
    if (escape) { escape = false; continue; }
    if (ch === '\\' && inString) { escape = true; continue; }
    if (ch === '"') inString = !inString;
    if (!inString) {
      if (ch === '{' || ch === '[') open++;
      if (ch === '}' || ch === ']') open--;
    }
  }
  let repaired = str.trimEnd();
  if (repaired.endsWith(',')) repaired = repaired.slice(0, -1);
  for (let i = 0; i < open; i++) repaired += '}';
  return repaired;
}

/* ============ POST /api/generate-gemini — dietex plan generation ============ */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Same gate as server.js's /api/* middleware: 401 JSON, never the login page.
  if (AUTH_TOKEN && !isAuthed(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const body = await readBody(req);
  const { patientSummary } = body || {};
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Server is missing GEMINI_API_KEY configuration' });
  if (!patientSummary) return res.status(400).json({ error: 'Missing patient summary' });

  let skillText;
  try {
    skillText = loadSkill();
  } catch (e) {
    console.error('[generate-gemini] skill load failed:', e.message);
    return res.status(500).json({ error: e.message });
  }

  const outputInstructions = `## OUTPUT FORMAT

You are generating a DIET-EX prescription for a SugarCARE patient.
Respond ONLY in valid JSON. No markdown, no preamble, no text outside the JSON object.

Return a single JSON object with exactly these fields:

{
  "patientProfile": {
    "name": string | null,
    "age": number,
    "sex": "M" | "F",
    "weight": number,
    "height": number,
    "bmi": number,
    "icmrCategory": "Normal" | "Overweight ≥23" | "Obese ≥25",
    "primaryDisease": string,
    "comorbidities": [string],
    "hba1c": string | null,
    "egfr": number | null,
    "bp": string | null,
    "activityLevel": "Sedentary" | "Light" | "Moderate" | "Active",
    "occupation": string,
    "onGlp1Ra": boolean,
    "currentIntake": string | null
  },

  "calorieCalculation": {
    "ibwLow": number,
    "ibwHigh": number,
    "bmr": number,
    "tee": number,
    "diseaseAdjustment": string,
    "dailyTarget": number,
    "floorHit": boolean
  },

  "macroTargets": {
    "diseasePattern": string,
    "carbGrams": number,
    "carbPercent": number,
    "proteinGrams": number,
    "proteinPerKgIbw": number,
    "fatGrams": number,
    "fatPercent": number,
    "fibreGrams": number,
    "waterLitres": number,
    "sodiumNote": string | null
  },

  "mealPlan": {
    "earlyMorning": string,
    "breakfast": { "options": [string], "kcal": number },
    "lunch": { "options": [string], "kcal": number, "riceNote": string },
    "dinner": { "options": [string], "kcal": number },
    "snacks": { "midMorning": string, "evening": string, "kcal": number }
  },

  "foodGuide": {
    "increase": [string],
    "reduce": [string],
    "avoid": [string]
  },

  "exercisePrescription": {
    "fitnessGrade": number,
    "aerobic": {
      "type": string,
      "targetMinPerWeek": number,
      "postMealWalk": string
    },
    "resistance": {
      "type": string,
      "frequencyPerWeek": number,
      "durationMin": number
    },
    "progression": {
      "week1_2": string,
      "month1": string,
      "month3": string
    },
    "diseaseFlag": string | null
  },

  "festivalAlert": string | null,

  "coordinatorNotes": {
    "acceptanceGapStage": string,
    "altMedicine": string,
    "familyCookEngaged": string,
    "whatsappCheckin": string,
    "criticalNote": string | null,
    "ibwFlag": string | null,
    "nextReview": string
  },

  "returnEarlierIf": [string]
}

## CONTENT RULES — MANDATORY

IBW / CALORIE FLOOR:
- ibwLow / ibwHigh MUST be the full BMI-based range from the skill (23–25 × height_m²). Never collapse to one number.
- If height <150cm, OR the IBW range and actual weight differ by >35%, put that edge-case note ONLY in coordinatorNotes.ibwFlag (e.g. "Height <150cm — IBW range is a reference target, not literal goal"). NEVER mention this "formula edge case" language anywhere in patient-facing fields.
- If the absolute calorie safety floor (1,200 kcal female / 1,500 kcal male) would be breached by the deficit, set floorHit=true, dailyTarget=TEE (maintenance, no deficit), and phrase diseaseAdjustment in plain patient-friendly terms (e.g. "Maintenance calories — no reduction this visit"). Do not use the word "floor" or reference the underlying formula to the patient.

EARLY MORNING:
- Recommend plain warm water on empty stomach.
- Do NOT recommend fenugreek soaked water (uluva vellam). Patients add without watching quantity. We do not recommend this.

MEAL OPTION RULES (mandatory):
- Option A and Option B within the same meal MUST be nutritionally equivalent — same protein, carb, and fibre within ±10%. Never pair a protein source (e.g. egg) in one option against a plain carb (e.g. chutney) in the other — match protein with protein.
- If buttermilk appears in Option A, Option B must include an equivalent (curd ½ cup = buttermilk 1 glass).
- Insulin timing: if the patient is on premixed insulin (Mixtard, Wosulin 30/70) or Acrapid/regular insulin, weave the timing directly into the relevant meal option text — "ഭക്ഷണത്തിന് 20–30 മിനിറ്റ് മുമ്പ്" (20–30 min BEFORE the meal). If the patient data says "after meals," treat it as a data-entry error and still output "before meals."
- Dinner: prefer roti, ragi kanji (porridge), or ragi chapati over rice. Do NOT use "ragi mudde" — patients in Malappuram don't recognise it.

MEDICATION NOTES:
- You may include "Avoid painkillers (NSAIDs) without doctor's advice."
- Do NOT include "Paracetamol is safe" or make safety claims about any specific drug. That is a doctor-level decision, not a diet plan recommendation.

FOOD GUIDE PLACEMENT:
- Eggs: ALWAYS list under "increase," 1–2/day. NEVER place eggs under "reduce" or "avoid," regardless of LDL or cholesterol values — lipid-driven dietary restriction is a doctor decision (sugarcare-clinical), not a diet-plan decision.
- Salt: goes under "reduce," never "avoid" — salt isn't eliminated. Phrase as "don't add salt after serving" (ഭക്ഷണം വിളമ്പിയ ശേഷം ഉപ്പ് ചേർക്കരുത്), not a hard ban.
- Red meat / organ meat: goes under "avoid," never "reduce." Do NOT say "1×/week allowed" — patients read any allowance as permission to eat large quantities.
- Snack items: list only the recommended snack. Do not include problem/warning commentary (e.g. "this is too little!") in patient-facing foodGuide or mealPlan.snacks — that kind of analysis belongs in coordinatorNotes only, never patient-facing.

RETURN EARLIER IF:
- Do NOT include specific glucose thresholds (e.g. "above 126 mg/dL"). Values change per patient.
- Do NOT include frequent urination or excessive thirst as return triggers. These are common diabetes symptoms managed through diabetes treatment itself — no separate treatment exists.
- DO include exactly 2 lines by default:
  1. "If you experience sudden tremors or weakness, check your sugar and inform the dietitian/doctor."
  2. "If sugar is very high when checked, inform the dietitian/doctor."
- ONLY if the patient has diabetic neuropathy (or numbness/tingling in feet is mentioned in comorbidities/currentIntake), ADD a third line: any wound or blister on the foot → visit immediately. Otherwise keep it to exactly 2 lines. No specific thresholds in any line.

PATIENT-FACING DISPLAY RULES:
- age is a bare number only — no unit, no Malayalam duration word (e.g. never "32 വർഷം"). The renderer adds no suffix; do not embed one in any string field either.
- Do NOT reference BP values, HbA1c trends, weight-change commentary, or "before/after" comparisons anywhere in patient-facing fields (mealPlan, foodGuide, exercisePrescription, returnEarlierIf, festivalAlert). That context belongs only in coordinatorNotes.
- Never use "reversal" language for diabetes — the approved framing is "നിയന്ത്രണം" (control).

MEAL PLAN:
- Use Kerala-specific foods and preparations.
- Rice portions: max ¾ cup/meal for T2DM. Frame as right-sizing, not removing.
- Coconut oil: max 1 tsp/meal. Do not eliminate coconut.
- Include fish (sardine/mackerel) 5×/week.
- All meal descriptions should be specific with portion sizes.

LANGUAGE:
- All output fields must be in English only.
- coordinatorNotes stay in English (staff-facing).`;

  // Gemini takes one system string rather than Anthropic's cacheable block array.
  const systemText = `${skillText}\n\n${outputInstructions}`;

  const userMessage = `Patient summary from DM Pro:
${patientSummary}

Generate the complete DIET-EX prescription for this patient. Respond in valid JSON only — exactly the schema specified. All output must be in English only.`;

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: {
            maxOutputTokens: 10000,
            temperature: 1,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    if (!r.ok) {
      const err = await r.text();
      return res.status(r.status).json({ error: err });
    }

    const data = await r.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const stopReason = data.candidates?.[0]?.finishReason;

    console.log('[generate-gemini] finishReason:', stopReason,
      '| output_tokens:', data.usageMetadata?.candidatesTokenCount,
      '| thoughts_tokens:', data.usageMetadata?.thoughtsTokenCount ?? 0);

    if (stopReason === 'MAX_TOKENS') {
      console.warn('[generate-gemini] response was truncated by maxOutputTokens');
    }

    // Gemini omits content.parts entirely when a candidate is cut off during
    // thinking or blocked — that would otherwise parse to {} and return a 200
    // with an empty plan.
    if (!data.candidates?.[0]?.content?.parts?.[0]?.text) {
      console.error('[generate-gemini] no text in candidate; finishReason:', stopReason);
      return res.status(502).json({
        error: 'Gemini returned no content (finishReason: ' + (stopReason || 'unknown') + ')',
        stopReason
      });
    }

    const clean = raw.replace(/```json\s*|```\s*/g, '').trim();

    let parsed;
    let wasRepaired = false;
    try {
      parsed = JSON.parse(clean);
    } catch (e) {
      try {
        parsed = JSON.parse(repairJSON(clean));
        wasRepaired = true;
        console.log('[generate-gemini] JSON repaired successfully');
      } catch (e2) {
        console.error('[generate-gemini] JSON.parse failed:', e.message);
        return res.status(502).json({
          error: 'Gemini returned non-JSON or truncated output: ' + e.message,
          stopReason
        });
      }
    }

    const isPartial = stopReason === 'MAX_TOKENS';
    if (isPartial || wasRepaired) {
      parsed._meta = {
        ...(isPartial ? { partial: true } : {}),
        ...(wasRepaired ? { repaired: true } : {}),
        stopReason
      };
    }

    // Gemini has no prompt caching on this endpoint — cache fields stay 0 so the
    // client's _usage renderer keeps working unchanged.
    parsed._usage = {
      input_tokens:  data.usageMetadata?.promptTokenCount ?? 0,
      output_tokens: data.usageMetadata?.candidatesTokenCount ?? 0,
      cache_read:    0,
      cache_create:  0,
      provider:      'Google',
      model:         GEMINI_MODEL,
    };

    return res.status(isPartial ? 206 : 200).json(parsed);
  } catch (e) {
    console.error('[generate-gemini] request failed:', e.message);
    return res.status(502).json({ error: 'Generation failed: ' + e.message });
  }
}
