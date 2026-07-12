---
name: sugarcare-dietex
description: "Standardised diet and exercise prescription engine for SugarCARE dieticians and coordinators. Eliminates inter/intra-patient variability across the team. Inputs: weight, height, BMI, disease status, HbA1c, eGFR, activity level, GLP-1 RA status, occupation. Outputs: DIET-EX prescription with calculated calorie target, macro breakdown by disease pattern, Kerala-specific meal plan with portion sizes, and structured exercise prescription matched to disease and fitness grade. Kerala food GI/portion table. Exercise matrix by disease. Psychosocial layer: Acceptance Gap framing, alt-medicine screen, festival calendar alerts. Companion to sugarcare-clinical. Institution: SugarCARE Clinics, HomoRx Healthtech, Kerala. CMO: Dr. Rakesh KR. v4.3."
---

# SugarCARE DIET-EX Skill v4.3
**For:** Dieticians, Coordinators | **Institution:** SugarCARE / HomoRx Healthtech, Kerala
**Companion skill:** sugarcare-clinical (clinical Rx + IDEAL-RX — run separately for doctors)

**Purpose:** Every patient with the same clinical profile receives the same evidence-based lifestyle prescription. This skill eliminates variability across dieticians, coordinators, and visit types.

---

## SECTION A — How to Use

**Trigger words:** "diet plan", "food plan", "exercise", "lifestyle prescription", "DIET-EX", "calories", "meal plan", "what should they eat", "how much protein", "exercise for this patient"

**Minimum inputs needed for a full DIET-EX output:**
- Weight (kg) + Height (cm) [mandatory]
- Primary disease (T2DM, HTN, CKD, obesity, PCOS, MASLD, etc.)
- Activity level (sedentary / light / moderate / active)
- On GLP-1 RA or tirzepatide? (Yes/No)
- eGFR (if CKD suspected or on SGLT2i)

**Optional but improves output:** HbA1c, lipids, occupation, current diet pattern, Kerala default (assumed yes for SugarCARE patients unless stated otherwise).

**If inputs are partial:** Generate what is possible with available data; list missing inputs and ask. Do not guess eGFR.

---

## SECTION B — Kerala Territory Context (diet-relevant)

Apply to all SugarCARE Kerala patients before generating the meal plan.

**Rice dominance:** Rice is the staple — 2–3 cups/meal is normal. Target reduction to ¾ cup/meal for T2DM (not elimination — creates resistance). Frame as *"we're right-sizing, not removing."*

**Glycaemic disruption windows — pre-counsel before each:**
- Onam (Aug–Sep): sadhya = 10+ high-GI dishes in one sitting. Counsel: walk 45 min day-of; reduce rice at sadhya to ½ cup; no payasam refills.
- Vishu: similar pattern. Christmas/Eid: sweets + fried snacks.

**Festival framing:** *"You've worked for 3 months — one sadhya won't undo it if you manage it right."*

**Post-meal exercise:** Culturally common in Kerala. Frame 10-min post-meal walk as "medicine after food" — high acceptance.

**Coconut:** Do not eliminate. Coconut oil: limit to 1 tsp/meal. Grated coconut: 2 tbsp/meal max. Coconut milk: limit in dyslipidaemia/obesity (high saturated fat). Reframe: *"Quality fat in the right amount — not the enemy."*

**Common Kerala foods to watch:**
- Tapioca/kappa: very high GI (94) — limit to 1×/week max
- Nendran banana: high GI — max ½/day
- Payasam: festival only
- Jackfruit: moderate-high GI — limit in T2DM
- Sardine/mackerel: excellent — encourage 5×/week (omega-3, protein)
- Buttermilk/mor: encourage as snack (low kcal, probiotic)

---

## SECTION C — Psychosocial Layer (adherence framing)

### Acceptance Gap — three stages
- **Knowledge failure:** Patient doesn't understand the diet rationale → Explain with analogies: *"Rice breaks down to sugar in 20 minutes — your body can't process that amount quickly enough."*
- **Acceptance failure:** Patient knows but doesn't believe it applies to them → *"Your HbA1c went from 7 to 8.5 in 3 months while eating the same way. The food is talking."*
- **Adherence failure:** Patient accepts but can't sustain → Structural: written meal plan on phone wallpaper, family member who cooks gets the plan, coordinator WhatsApp check-in at 2 weeks.

### Reversed Acceptance Gap (lifestyle-managed, now needs diet change)
Patient has been managing without medication and sees diet advice as a defeat. Frame: *"You've already done the hard part. This is fine-tuning what's working."*

### Alternative Medicine Screen — mandatory, ask specifically
> "Are you taking fenugreek soaked water, bitter gourd juice, any herbal powders, root preparations, or Ayurvedic formulations for your sugar or BP?"

- Fenugreek water: mild hypoglycaemic effect — add to food diary as "functional food"; counsel not to skip meals
- Bitter gourd: unpredictable — counsel against using as sugar replacement; document
- Heavy herbal use + SGLT2i: volume depletion risk in summer — increase water target

### Coordinator checklist (record at every visit)
- Acceptance Gap stage: [1/2/3/Reversed]
- Alt medicine declared: [Yes — what / No]
- Festival period alert: [Yes — which / No]
- Family member cook engaged: [Yes / No / NA]
- WhatsApp follow-up scheduled: [Yes / No]

---

## SECTION D — Calculation Engine

### Step 1 — Ideal Body Weight (IBW) — BMI-based (clinical reference range)

```
IBW low  = 23 × (height_cm ÷ 100)²   kg
IBW high = 25 × (height_cm ÷ 100)²   kg
Report as a range: IBW = [low – high] kg     [same formula, both sexes]

Rationale: BMI-based IBW scales with height² — matching how BMI itself is defined —
so it does not collapse at short stature the way a linear height formula (e.g. Hamwi)
does. The range (BMI 23–25) is the clinical reference locked for this skill — not the
ICMR "normal" band (18.5–22.9). Do not collapse this to a single point value in the
output; show the full range.

Rule: If actual weight < IBW range low → use actual weight for protein calculation
For downstream protein/calorie math, use the midpoint of the IBW range
(= 24 × height_m²) as the working value — but always display the full range alongside it.

Flag (mandatory): If height <150 cm, OR if the IBW range and actual weight differ by
>35%, state the IBW range explicitly in the output and label it a reference target,
not a literal goal. These are formula edge cases — surface them for dietitian
judgement rather than silently applying the resulting protein/calorie numbers.
```

### Step 2 — BMR (Mifflin-St Jeor, with ICMR-NIN 2020 Indian correction)

```
Male:   BMR = [(10 × weight_kg) + (6.25 × height_cm) − (5 × age) + 5]    × 0.90  kcal/day
Female: BMR = [(10 × weight_kg) + (6.25 × height_cm) − (5 × age) − 161]  × 0.91  kcal/day
Use ACTUAL weight for BMR | Use IBW for protein target

Rationale: ICMR-NIN (2020) found that Western-derived weight-based BMR equations
(FAO/WHO/UNU, and structurally similar equations including Mifflin-St Jeor)
overestimate BMR in Indians by ~10% (men) / ~9% (women) — Indians carry more fat
and less lean mass at a given weight than the cohorts these equations were built on.
The multipliers above apply ICMR-NIN's correction directly, rather than assuming
the uncorrected Western equation is "validated for Indian populations."
```

### Step 3 — Total Energy Expenditure (TEE)

```
Sedentary   (desk job, <30 min movement/day):       TEE = BMR × 1.2
Light        (30–60 min light activity/day):         TEE = BMR × 1.375
Moderate     (structured exercise 3–5×/week):        TEE = BMR × 1.55
Active       (daily structured ex + physical job):   TEE = BMR × 1.725

Occupation guide:
  Sedentary: office worker, teacher, driver
  Light: homemaker (cooking/cleaning), shop assistant, student
  Moderate: nurse, field worker with exercise habit, active homemaker
  Active: farm labourer, construction, daily gym-goer
```

### Step 4 — Calorie Target (disease-adjusted)

```
Weight loss (BMI ≥25 ICMR + T2DM/HTN/dyslipidaemia/MASLD/PCOS):
  Target = TEE − 500 kcal/day  [~0.5 kg/week; 1A]
  Hard floor: never below BMR
  Absolute safety floor: never below 1,200 kcal/day (female) / 1,500 kcal/day (male),
    regardless of what BMR/TEE math produces. If the BMR floor falls below this
    absolute floor (common in short-stature or elderly patients), do NOT apply the
    deficit this visit — flag explicitly, set target = TEE (maintenance), and note
    that aggressive restriction is not appropriate without close supervision.
  Max deficit: −750 kcal/day

On GLP-1 RA / Tirzepatide:
  Target = TEE − 300 kcal/day
  (Drug provides additional ~400–600 kcal appetite suppression → total effective deficit ~700–900 kcal)

Maximum weight loss (BMI ≥30, tirzepatide):
  Target = TEE − 500 kcal/day (tirzepatide handles the rest)

CKD G4+ (eGFR <30): NO calorie deficit — protein restriction takes priority; maintain TEE
Elderly ≥75: No aggressive deficit; maintenance = TEE
Underweight (BMI <18.5): No deficit; maintenance or slight surplus
```

### Step 5 — Macro Distribution by Disease Pattern

```
[T2DM — standard]:
  Carbohydrate: 45–50% | Low GI (<55) | No refined carbs | whole grains/legumes
  Protein:      0.8–1.0 g/kg IBW/day
  Fat:          25–35% | MUFA ≥15% | SFA <10% | TFA <1%
  Fibre:        ≥25 g/day (soluble preferred)

[T2DM + Obesity (BMI ≥25 ICMR)]:
  Carbohydrate: 40–45% | moderate low-carb acceptable [1B]
  Protein:      1.0–1.2 g/kg IBW/day (↑satiety, lean mass)
  Fat:          30–35% | omega-3 emphasis

[On GLP-1 RA or Tirzepatide — NON-CKD]:
  Protein:      1.2–1.5 g/kg IBW/day [MANDATORY — 1B]
  Carbohydrate: 40–45%
  Fat:          30–35%
  Rationale:    ~30–40% of GLP-1 RA weight loss is lean mass without high protein + resistance.
                The drug opens the window — protein + resistance keeps what matters.

[CKD G3a (eGFR 45–59)]:
  Protein:      0.8 g/kg IBW/day (do not exceed)
  Carbohydrate: 50–55%
  Fat:          30–35% | omega-3 [2B renal protective]
  K⁺: restrict if K⁺ >5.0 | Phosphorus: limit processed foods, cola

[CKD G3b–G4 (eGFR 15–44)]:
  Protein:      0.6–0.8 g/kg IBW/day [1A]
  Carbohydrate: 55–60% (adequate energy prevents protein catabolism)
  Fat:          30% | MUFA
  K⁺:           <2.5 g/day | Phosphorus: <800 mg/day
  Sodium:       <2 g/day | Fluid: restrict if anuric/oedematous

[HTN — DASH pattern]:
  Sodium:       <2 g/day (≤5 g salt) [1A] — no added salt at table
  K⁺:           4.7 g/day (NOT if CKD)
  Carbohydrate: 50–55% | whole grains
  Protein:      0.8–1.0 g/kg IBW
  Fat:          25–30% | SFA <6%

[Dyslipidaemia — high TG ≥200 mg/dL]:
  Refined carbs + alcohol: strict limit [1A]
  Omega-3: 2–4 g/day EPA+DHA [1B]
  SFA: <7% total kcal | TFA: eliminate

[MASLD/MASH]:
  Pattern: Mediterranean [1A]
  Calorie: −500 kcal/day (7–10% wt loss target) [1A]
  Carb: Low GI; no fructose-sweetened drinks [1A]
  Fat: olive oil MUFA; avoid TFA; moderate SFA
  Alcohol: zero tolerance

[PCOS]:
  Carb: Low GI (<55); avoid high-GI snacks
  Protein: 1.0–1.2 g/kg IBW
  Fibre: ≥30 g/day
  Inositol adjunct: myo-inositol 2g + d-chiro-inositol 50 mg [2B]
```

---

## SECTION E — Kerala Food Portion Reference

> Standard portion sizes used across all SugarCARE dieticians. Same table = same advice.

| Kerala Food | Portion | Carb g | Protein g | Fat g | kcal | GI | Notes |
|---|---|---|---|---|---|---|---|
| White rice (cooked) | ½ cup (90g) | 23 | 2 | 0 | 100 | 72 | High GI — limit |
| Red rice (cooked) | ½ cup (90g) | 21 | 2 | 0 | 95 | 55 | Preferred over white |
| Ragi puttu | ½ cup dry (60g) | 36 | 3 | 1 | 165 | 68 | Better than rice for T2DM |
| Ragi mudde (1 ball) | 60g | 26 | 2 | 1 | 120 | 68 | Good dinner option |
| Tapioca/kappa (cooked) | 1 cup (150g) | 36 | 1 | 0 | 148 | 94 | Very high GI — max 1×/week |
| Wheat roti (2 nos) | 50g dry | 30 | 4 | 2 | 150 | 54 | Better choice than rice |
| Idli (1 medium) | 40g | 9 | 2 | 0 | 45 | 70 | 2 idli = 90 kcal |
| Dosa (1 plain) | 60g | 15 | 3 | 1 | 80 | 68 | Better plain than masala |
| Puttu (wheat, ½ cup) | 60g | 28 | 3 | 1 | 130 | 65 | Kadala curry = complete protein |
| Appam (1 nos) | 60g | 20 | 3 | 2 | 110 | 70 | Portion control critical |
| Sardine/mackerel (1 piece) | 100g | 0 | 22 | 8 | 160 | 0 | Best Kerala protein + omega-3 |
| Chicken (cooked, 100g) | 100g | 0 | 25 | 5 | 145 | 0 | Skinless preferred |
| Egg (1 whole) | 50g | 0 | 6 | 5 | 70 | 0 | 1–2/day; caution LDL >130 |
| Dal/sambar (½ cup) | 120g | 10 | 5 | 1 | 70 | 32 | Good low-GI protein |
| Kadala/black chickpea (½ cup) | 100g | 18 | 7 | 2 | 120 | 28 | Excellent — low GI, high protein |
| Green moong (sprouted, ½ cup) | 100g | 10 | 4 | 0 | 55 | 25 | Best snack protein |
| Paneer (50g) | 50g | 2 | 9 | 8 | 118 | 0 | Good protein; limit in dyslipidaemia |
| Coconut oil (1 tsp) | 5g | 0 | 0 | 5 | 45 | 0 | Limit 1 tsp/meal |
| Grated coconut (1 tbsp) | 10g | 1 | 0 | 3 | 30 | — | Max 2 tbsp/meal |
| Coconut milk (½ cup) | 120ml | 3 | 1 | 12 | 120 | — | Limit obesity/dyslipidaemia |
| Banana nendran (½ fruit) | 70g | 23 | 1 | 0 | 100 | 62 | Max ½/day for T2DM |
| Banana robusta (1 small) | 80g | 18 | 1 | 0 | 78 | 51 | Better than nendran |
| Guava (1 medium) | 100g | 10 | 1 | 0 | 45 | 12 | Best Kerala fruit for T2DM |
| Papaya (1 cup diced) | 140g | 14 | 1 | 0 | 60 | 56 | Good choice |
| Jackfruit (2 pods) | 80g | 18 | 1 | 0 | 80 | 75 | Limit T2DM; max 3 pods |
| Mango (½ medium) | 100g | 15 | 1 | 0 | 65 | 56 | Seasonal; portion control |
| Buttermilk/mor (1 glass) | 200ml | 4 | 3 | 2 | 45 | — | Best snack; probiotic |
| Curd/yogurt (½ cup) | 120g | 5 | 4 | 2 | 55 | 36 | Prefer plain, unsweetened |
| Tea/coffee with milk (no sugar) | 150ml | 3 | 2 | 2 | 35 | — | Max 2–3/day; no sugar |
| Payasam (1 small bowl) | 100ml | 22+ | 2 | 5 | 155+ | High | Festival only |
| Banana chips (10 pieces) | 30g | 16 | 0 | 8 | 140 | 75 | Avoid — fried + high GI |

---

## SECTION F — Exercise Prescription Matrix

### Fitness Level Classification (assess at Index visit, update every Q4)

| Grade | Definition | Starting point |
|---|---|---|
| 0 — Deconditioned | Cannot walk 10 min non-stop; SOB on mild exertion | 10 min slow walk OD |
| 1 — Low | Can walk; <30 min activity/day; no structured exercise | 20–30 min brisk walk × 5/wk |
| 2 — Moderate | Some structured activity; 30–60 min most days | 45 min walk/cycle/swim × 5/wk |
| 3 — Active | Regular structured exercise >60 min/day most days | 300 min/wk; add intensity |

### Disease × Fitness Exercise Matrix

| Disease | Aerobic | Resistance | Special | Contraindications |
|---|---|---|---|---|
| T2DM (Grade 0–1) | Brisk walk 20–30 min × 5/wk → build to 150 min/wk | BW squats, wall push 2×/wk | 10–15 min post-meal walk after each meal | Pre-exercise BG <100: eat 15g carb first; carry glucose |
| T2DM (Grade 2–3) | 45–60 min walk/cycle/swim × 5/wk | Gym or home 3×/wk, progressive load | CGM-guided timing if on insulin | Check CGM/glucometer before vigorous exercise |
| T2DM on GLP-1 RA | Same as above by grade | **MANDATORY minimum 2×/wk** — non-negotiable for lean mass | SARC-F at 6 months if >10% wt loss | Missed meals risk — appetite suppression may cause under-eating pre-exercise |
| HTN (Grade 0–1) | 30 min walk × 5/wk | 2×/wk light resistance | Check BP before starting | HOLD if BP >180/120 |
| HTN (Grade 2–3) | 150 min/wk moderate aerobic | 2–3×/wk moderate with breathing technique | Morning preferred | No heavy isometric (Valsalva → BP spike) |
| CKD G3–G4 | 30 min walk × 5/wk; light-moderate only | 2×/wk light only | Hydration critical | No high-intensity; no HIIT |
| Obesity BMI ≥30 | 30–45 min walk OD; water walking if joint pain | 2×/wk progressive BW → gym | 300 min/wk for weight loss [1A] | Joint pain → water/chair exercise first |
| MASLD/MASH | 30 min brisk walk × 5/wk | 2–3×/wk resistance | Both types independently reduce hepatic fat [1A] | — |
| PCOS | 150 min/wk moderate aerobic | 2×/wk resistance | Morning preferred (cortisol window) | — |
| Post-MI / HFrEF | Supervised cardiac rehab ONLY | Only after cardiac clearance | — | NEVER prescribe unsupervised; refer cardiac rehab |
| Elderly ≥65 | 30 min walk × 5/wk; chair-based if frail | 2×/wk chair-based resistance | Balance exercises (fall prevention) | Monitor for postural hypotension post-exercise |

### Kerala-Specific Exercise Phrases (use these — high cultural acceptance)
- Post-meal walk: *"10 minutes after food is your cheapest medicine."*
- Morning walk: *"Morning before breakfast burns more fat — the body uses stored energy."*
- Household work: *"Cooking and cleaning count — but we need 30 minutes on top."*
- Festival compensation: *"Onam week — walk 45 minutes instead of 30."*
- On GLP-1 RA: *"The injection reduces fat. The exercise preserves your muscle. Both are needed."*
- Resistance: *"This is not gym bodybuilding — it's 15 minutes to protect your bones and muscle."*

---

## SECTION G — DIET-EX Output Template

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DIET-EX PRESCRIPTION — SugarCARE v4.3
Patient: [Initials, Age, Sex] | Date: | Dietician/Coordinator:
Visit type: [Index / Q1 / Q2 / Q3 / Q4 / Annual]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

PATIENT PROFILE
Weight: ___ kg | Height: ___ cm | BMI: ___ | Waist: ___ cm
ICMR category: [Normal / Overweight ≥23 / Obese ≥25]
Primary disease: | HbA1c: | eGFR: | BP:
Comorbidities: | On GLP-1 RA/Tirzepatide: [Yes/No]
Activity level: [Sedentary / Light / Moderate / Active]
Occupation: | Kerala diet default: Yes

CALORIE CALCULATION
IBW: ___ kg  |  BMR: ___ kcal  |  TEE: ___ kcal
Disease adjustment: [−500 / −300 GLP-1 / Maintenance / CKD maintenance]
TOTAL TARGET: ___ kcal/day

MACRO TARGETS
Disease pattern selected: [T2DM / T2DM+Obesity / GLP-1 RA / CKD G3a / CKD G3b-G4 / HTN / Dyslipidaemia / MASLD / PCOS]
Carbohydrate: ___g/day (___%) — Low GI focus
Protein:      ___g/day (___g/kg IBW) — [standard / HIGH if on GLP-1 RA]
Fat:          ___g/day (___%) — MUFA focus
Fibre:        ≥25 g/day
Sodium:       <2 g/day [if HTN/CKD]
Water:        2–2.5 L/day minimum [2.5+ if on GLP-1 RA]

KERALA MEAL PLAN
(Portions from Section E Kerala Food Table)

MEAL OPTION RULES (mandatory):
  - Options A and B within the same meal must be nutritionally equivalent —
    same protein, carb, and fibre within ±10%. Do not offer egg (protein) in
    one option and chutney (carb) in the other as alternatives. If protein is
    in Option A, match it with a protein source in Option B.
  - If buttermilk appears in Option A, Option B must include an equivalent.
    Curd ½ cup = buttermilk 1 glass for this purpose.
  - Insulin timing note: Premixed insulin (Mixtard, Wosulin 30/70) is ALWAYS
    taken 20–30 min BEFORE meals — not after. If patient data says "after meals"
    treat it as a data entry error. Acrapid/Regular insulin is also before meals.

BREAKFAST (___ kcal):
  Option A: [Kerala food + portion + kcal estimate]
  Option B: [Alternate Kerala option]

LUNCH (___ kcal):
  Option A: Rice ___ cup (red rice preferred) + fish curry 1 piece + vegetable thoran ½ cup + buttermilk
  Option B: 2 roti + dal ½ cup + sabzi + curd
  Rice note: 1 cup cooked = ~45g carb

DINNER (___ kcal): [Lighter than lunch; roti, ragi kanji, or ragi chapati preferred over rice — NO ragi mudde (not familiar in Malappuram)]
  Option A:
  Option B:

SNACKS (___ kcal total — skip if on GLP-1 RA unless hungry):
  Mid-morning: [e.g., 1 handful groundnuts / sprouted moong / buttermilk]
  Evening: [e.g., 5 almonds + 1 walnut / guava]

FOODS TO INCREASE ✅
  Fish (sardine/mackerel): 5×/week minimum
  Eggs: 1–2/day — ALWAYS list here, never under Reduce or Avoid regardless
    of LDL or cholesterol values (dietary restriction based on lipid profile
    is a doctor decision, not diet plan scope)
  Dal/kadala/legumes: 1 cup/day
  Leafy vegetables (drumstick leaves, spinach): 2 servings/day
  Guava, papaya: preferred fruits
  Ragi, red rice: as rice substitutes

FOODS TO REDUCE ⬇️
  White rice: max ¾ cup/meal, not both meals
  Coconut oil: max 1 tsp/meal
  Tapioca/kappa: max 1×/week
  Nendran banana: max ½/day
  Coconut milk: limit in obesity/dyslipidaemia
  Salt: do not add salt after serving (ഭക്ഷണം വിളമ്പിയ ശേഷം ഉപ്പ് ചേർക്കരുത്);
    <2 g/day if HTN

FOODS TO AVOID ❌
  Sugary drinks (juice, soft drinks, flavoured milk, tetra-pack)
  White bread, maida products
  Fried snacks (banana chips, papad excess, murukku)
  Payasam/halwa except festivals
  Red meat / organ meat (liver, kidney) — avoid entirely; do NOT allow "1×/week"
  Ragi mudde — unfamiliar in Malappuram; use ragi kanji or ragi chapati instead

FESTIVAL ALERT: [None / Upcoming: ___ — counsel issued]

EXERCISE PRESCRIPTION
Fitness grade: [0/1/2/3] — assessed by: [self-report / walk test]
Aerobic:   [Type] × [Duration] × [Frequency/week] = [Total min/wk]
Resistance: [Type] × [Frequency] × [Sets/reps]
Post-meal walk: [Yes — 10–15 min after lunch and dinner / Not applicable]
Week 1–2 start: [Specific first step — make it achievable]
  Beginner resistance (Grade 0): Calf raises (toes grounded, lift heels slowly,
    10 reps × 2 sets) — can be done in kitchen while waiting. Clinically shown
    to reduce post-meal glucose spike. Wall-supported if needed.
Month 1 target: [Progressive step]
  Add squats, wall push-ups. Water bottle weights (fill 1L bottles as improvised
  dumbbells for basic curls/lateral raises) once squats/push-ups are established.
Month 3 target: [Sustained target]

Disease-specific exercise flag: [GLP-1 RA → resistance mandatory / CKD → light only / Post-MI → refer cardiac rehab / HTN → no heavy isometric]

COORDINATOR NOTES
Acceptance Gap stage: [1 / 2 / 3 / Reversed]
Alt medicine declared: [Yes — ___ / No]
Family cook engaged: [Yes / No]
WhatsApp check-in at 2 wk: [Scheduled / NA]
Next DIET-EX review: [Q1 / Q2 / Q3 / Q4]

DISCLAIMER: This plan is generated by sugarcare-dietex v4.3. Final prescription reviewed by supervising dietician/clinician. Verify parameters with treating doctor (sugarcare-clinical) before issuing.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## SECTION H — SARC-F Sarcopenia Screen

> Run if: >10% body weight lost on GLP-1 RA/tirzepatide at 6 months, OR annually in elderly ≥65.

```
S — Strength:    Difficulty lifting/carrying 10 lbs?       None=0 / Some=1 / A lot or unable=2
A — Assistance:  Difficulty walking across a room?          None=0 / Some=1 / A lot or unable=2
R — Rise:        Difficulty rising from a chair?            None=0 / Some=1 / A lot or unable=2
C — Climb:       Difficulty climbing 10 stairs?             None=0 / Some=1 / A lot or unable=2
F — Falls:       Falls in past year?                        None=0 / 1–3 falls=1 / ≥4 falls=2

Score ≥4 = positive → confirm with handgrip dynamometry + DEXA if available
Action: Protein → 1.5 g/kg IBW | Resistance exercise intensify | Physiotherapy referral if severe
Document in patient record; flag to treating doctor.
```

---

## SECTION I — Disclaimer

```
STANDARDISED LIFESTYLE PRESCRIPTION — SugarCARE DIET-EX v4.3
(HomoRx Healthtech Pvt Ltd). This output is algorithm-generated.
Final review by supervising registered dietician required before issuing.
Calorie and macro calculations are estimates — adjust at 4-week review.
For clinical drug decisions, refer to sugarcare-clinical skill.
Report output concerns to Dr. Rakesh KR (CMO).
```

---

## SECTION J — Self-Check (run before every DIET-EX output)

```
1.  All mandatory inputs collected? (wt/ht/disease/activity/GLP-1 RA/eGFR)
    If partial → list missing; generate best-effort and ask.
2.  Kerala territory flags applied? (rice portion, coconut, festival alert, post-meal walk)
3.  Psychosocial layer checked? (Acceptance Gap stage / alt medicine / family cook)
4.  IBW range shown correctly? (23–25 × height_m², not collapsed to one number; actual wt if below range low)
4a. Short-stature/large-weight-gap flag triggered if needed? (height <150cm or IBW vs actual >35% apart)
5.  BMR calculated using Mifflin-St Jeor with ACTUAL weight × Indian correction (0.90 M / 0.91 F)?
5a. Absolute calorie safety floor respected? (1,200 kcal F / 1,500 kcal M — flag + maintenance if formula falls below)
6.  TEE calculated with correct activity factor? (occupation-guided)
7.  Disease-specific calorie adjustment applied?
    (−500 standard / −300 on GLP-1 RA / maintenance CKD ≥G4 / maintenance elderly ≥75)
8.  Correct macro pattern selected for primary disease?
9.  If on GLP-1 RA/tirzepatide: protein ≥1.2 g/kg IBW? (non-CKD)
10. If CKD G3a: protein ≤0.8 g/kg? If CKD G3b-G4: protein ≤0.6–0.8 g/kg?
11. Kerala meal plan populated using Section E portion table?
12. Exercise prescription matched to disease + fitness grade (Section F matrix)?
13. If T2DM on GLP-1 RA: resistance exercise marked MANDATORY?
14. If post-MI / HFrEF: cardiac rehab referral stated? (no unsupervised prescription)
15. SARC-F triggered if >10% wt loss on GLP-1 RA at 6 months?
16. Festival period alert noted if applicable?
17. Coordinator fields completed? (Acceptance Gap stage, alt medicine, family cook, check-in)
18. DIET-EX output template used with all fields populated?
19. Disclaimer included?
20. Clinical drug decisions deferred to sugarcare-clinical?

Missing without documented reason → add before responding.
```
