import 'dotenv/config';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillText = fs.readFileSync(path.join(__dirname, 'SKILL-DIETEX.md'), 'utf8');

// Vercel serverless function duration — generation takes 30-60s, so raise from the 10s default.
// Hobby plan caps this at 60s; Pro plans can go higher if generations start timing out.
export const config = { maxDuration: 60 };

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

/* ============ Access password gate ============ */
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD || '';
const AUTH_TOKEN = ACCESS_PASSWORD
  ? crypto.createHash('sha256').update(ACCESS_PASSWORD).digest('hex')
  : '';
if (!ACCESS_PASSWORD) console.warn('[auth] ACCESS_PASSWORD not set — login gate is DISABLED');

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}
function isAuthed(req) {
  const c = req.cookies && req.cookies.sc_auth;
  return !!(c && AUTH_TOKEN && safeEqual(c, AUTH_TOKEN));
}

function loginPage(error) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SugarCARE DIET-EX · Sign in</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&family=Noto+Sans+Malayalam:wght@400;500&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;background:#FFFFFF;color:#1A0E50;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:1.5rem;}
  .card{width:100%;max-width:360px;background:#fff;border:1px solid #E2DFEB;border-radius:16px;box-shadow:0 8px 30px rgba(74,47,160,0.10);padding:2.25rem 2rem;text-align:center;}
  .logo{font-weight:800;font-size:2rem;line-height:1;color:#4A2FA0;}
  .logo span{color:#E86A1A;}
  .badge{display:inline-block;background:rgba(74,47,160,0.10);color:#4A2FA0;font-size:0.7rem;font-weight:700;padding:0.2rem 0.65rem;border-radius:99px;letter-spacing:0.06em;margin-top:0.4rem;}
  .tagline{font-family:'Noto Sans Malayalam',sans-serif;font-size:0.85rem;color:#5C5478;margin-top:0.5rem;}
  form{margin-top:1.75rem;}
  input[type=password]{width:100%;padding:0.7rem 0.85rem;border:1px solid #E2DFEB;border-radius:10px;font-size:1rem;font-family:inherit;color:#1A0E50;}
  input[type=password]:focus{outline:none;border-color:#4A2FA0;}
  button{width:100%;margin-top:0.85rem;padding:0.75rem;background:#4A2FA0;color:#fff;border:none;border-radius:10px;font-size:1rem;font-weight:600;font-family:inherit;cursor:pointer;}
  button:hover{opacity:0.92;}
  .error{margin-top:0.85rem;color:#C62828;font-size:0.85rem;font-weight:600;}
  .foot{margin-top:1.5rem;font-size:0.7rem;color:#9898B8;}
</style>
</head>
<body>
  <div class="card">
    <div class="logo">Sugar<span>CARE</span></div>
    <div class="badge">DIET-EX</div>
    <div class="tagline">കൂടെ ഉണ്ടാകും, കുടുംബം പോലെ</div>
    <form method="POST" action="/login">
      <input type="password" name="password" placeholder="Enter access password" autocomplete="current-password" autofocus required>
      <button type="submit">Enter</button>
      ${error ? '<div class="error">Incorrect password. Please try again.</div>' : ''}
    </form>
    <div class="foot">SugarCARE · HomoRx Healthtech · Authorised Dietitians Only</div>
  </div>
</body>
</html>`;
}

app.get('/login', (req, res) => {
  if (isAuthed(req)) return res.redirect('/');
  res.status(200).send(loginPage(false));
});
app.post('/login', (req, res) => {
  const pw = (req.body && req.body.password) || '';
  if (AUTH_TOKEN && safeEqual(pw, ACCESS_PASSWORD)) {
    res.cookie('sc_auth', AUTH_TOKEN, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000, sameSite: 'lax' });
    return res.redirect('/');
  }
  res.status(401).send(loginPage(true));
});

app.use((req, res, next) => {
  if (!AUTH_TOKEN) return next();
  if (isAuthed(req)) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Unauthorized' });
  res.status(401).send(loginPage(false));
});

app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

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

/* ============ POST /api/generate — dietex plan generation ============ */
app.post('/api/generate', async (req, res) => {
  const { patientSummary } = req.body || {};
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Server is missing ANTHROPIC_API_KEY configuration' });
  if (!patientSummary) return res.status(400).json({ error: 'Missing patient summary' });

  // Output instructions are kept UNCACHED so schema changes take effect immediately.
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

  const system = [
    { type: 'text', text: skillText, cache_control: { type: 'ephemeral', ttl: '1h' } },
    { type: 'text', text: outputInstructions }
  ];

  const userMessage = `Patient summary from DM Pro:
${patientSummary}

Generate the complete DIET-EX prescription for this patient. Respond in valid JSON only — exactly the schema specified. All output must be in English only.`;

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'prompt-caching-2024-07-31'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 10000,
        system,
        messages: [{ role: 'user', content: userMessage }]
      })
    });

    if (!r.ok) {
      const err = await r.text();
      return res.status(r.status).json({ error: err });
    }

    const data = await r.json();
    const raw = data.content?.[0]?.text || '{}';
    const stopReason = data.stop_reason;

    console.log('[generate] stop_reason:', stopReason,
      '| output_tokens:', data.usage?.output_tokens,
      '| cache_create:', data.usage?.cache_creation_input_tokens ?? 0,
      '| cache_read:', data.usage?.cache_read_input_tokens ?? 0);

    if (stopReason === 'max_tokens') {
      console.warn('[generate] response was truncated by max_tokens');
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
        console.log('[generate] JSON repaired successfully');
      } catch (e2) {
        console.error('[generate] JSON.parse failed:', e.message);
        return res.status(502).json({
          error: 'Claude returned non-JSON or truncated output: ' + e.message,
          stopReason
        });
      }
    }

    const isPartial = stopReason === 'max_tokens';
    if (isPartial || wasRepaired) {
      parsed._meta = {
        ...(isPartial ? { partial: true } : {}),
        ...(wasRepaired ? { repaired: true } : {}),
        stopReason
      };
    }

    parsed._usage = {
      input_tokens:  data.usage?.input_tokens ?? 0,
      output_tokens: data.usage?.output_tokens ?? 0,
      cache_read:    data.usage?.cache_read_input_tokens ?? 0,
      cache_create:  data.usage?.cache_creation_input_tokens ?? 0,
    };

    return res.status(isPartial ? 206 : 200).json(parsed);
  } catch (e) {
    console.error('[generate] request failed:', e.message);
    return res.status(502).json({ error: 'Generation failed: ' + e.message });
  }
});

app.use((err, req, res, next) => {
  console.error('[server] error:', err.message);
  res.status(400).json({ error: err.message });
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`SugarCARE DIET-EX server listening on :${PORT}`));
}

export default app;
