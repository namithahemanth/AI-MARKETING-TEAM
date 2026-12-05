import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';

// Parse server/.env into a module-scoped Map at load time.
// Storing in ENV (not process.env) means the dotenv v18 async hook that
// re-reads the file and corrupts CRLF values on Windows cannot affect us.
function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key) result[key] = val;
  }
  return result;
}

const __envdir = path.dirname(fileURLToPath(import.meta.url));
const ENV = parseEnvFile(path.join(__envdir, '.env'));

// Helper — reads from our parsed ENV first, falls back to process.env.
// Never returns the value itself in logs; callers only check truthiness.
function env(key) {
  return ENV[key] || process.env[key] || '';
}

const app = express();
const PORT = env('PORT') || process.env.PORT || 3001;

// Agnes AI base URL (OpenAI-compatible)
const AGNES_BASE_URL = 'https://apihub.agnes-ai.com/v1';

// Default model — fast, capable text model
const DEFAULT_MODEL = 'agnes-2.5-flash';

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:4173'] }));
app.use(express.json());

/**
 * Health check — lets the frontend know the server is up and whether the
 * API key is configured (without ever leaking the key itself).
 */
app.get('/api/health', (_req, res) => {
  const hasKey = Boolean(env('AGNES_API_KEY'));
  res.json({
    ok: true,
    agnesConfigured: hasKey,
    model: DEFAULT_MODEL,
  });
});

/**
 * POST /api/chat
 * Body: { agentId, agentName, agentRole, agentPersonality, userMessage, campaignContext? }
 * Returns: { reply: string } on success, { error: string } on failure.
 *
 * The AGNES_API_KEY is read server-side only — it is never sent to or visible
 * in the browser.
 */
app.post('/api/chat', async (req, res) => {
  const apiKey = env('AGNES_API_KEY');

  if (!apiKey) {
    return res.status(503).json({
      error: 'AGNES_API_KEY is not configured on the server. Add it to server/.env and restart.',
    });
  }

  const { agentId, agentName, agentRole, agentPersonality, userMessage, campaignContext } = req.body;

  if (!userMessage || typeof userMessage !== 'string' || !userMessage.trim()) {
    return res.status(400).json({ error: 'userMessage is required.' });
  }

  // Build a system prompt that gives the agent its identity and marketing context
  const contextBlock = campaignContext
    ? `\n\nCurrent campaign context:\n${campaignContext}`
    : '';

  const systemPrompt =
    `You are ${agentName || 'a marketing AI'}, a specialist AI agent in a marketing studio called MUSE. ` +
    `Your role is: ${agentRole || 'Marketing Specialist'}. ` +
    `Your personality: ${agentPersonality || 'Professional and helpful'}. ` +
    `You are advising a small-business owner on their marketing campaigns. ` +
    `Be concise, practical and specific. Limit responses to 3–5 paragraphs unless a list is clearly better. ` +
    `Never fabricate statistics or claim integrations are live unless told they are.` +
    contextBlock;

  let agnesRes;
  try {
    agnesRes = await fetch(`${AGNES_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage.trim() },
        ],
        max_tokens: 800,
        temperature: 0.7,
      }),
    });
  } catch (networkErr) {
    console.error('[agnes] Network error:', networkErr.message);
    return res.status(502).json({
      error: `Could not reach Agnes AI: ${networkErr.message}`,
    });
  }

  let payload;
  try {
    payload = await agnesRes.json();
  } catch {
    return res.status(502).json({ error: 'Agnes AI returned an unreadable response.' });
  }

  if (!agnesRes.ok) {
    const detail = payload?.error?.message || JSON.stringify(payload);
    console.error('[agnes] API error:', agnesRes.status, detail);
    return res.status(agnesRes.status).json({
      error: `Agnes AI error (HTTP ${agnesRes.status}): ${detail}`,
    });
  }

  const reply = payload?.choices?.[0]?.message?.content;
  if (!reply) {
    return res.status(502).json({ error: 'Agnes AI returned an empty response.' });
  }

  return res.json({ reply });
});

/**
 * POST /api/analyze
 * Body: { businessProfile: object, documents: [{ name, category, size }] }
 *
 * Sends the business profile and document metadata to Agnes AI for extraction.
 * Actual file contents are NOT sent (no file storage configured yet).
 * The endpoint extracts facts, suggests improvements, and builds a startup
 * baseline if applicable.
 *
 * Returns:
 *   { confirmedFacts, suggestions, baseline } on success
 *   { error, noKey: true } when AGNES_API_KEY is missing
 */
app.post('/api/analyze', async (req, res) => {
  const apiKey = env('AGNES_API_KEY');

  if (!apiKey) {
    return res.status(503).json({
      error: 'AGNES_API_KEY is not configured. Add it to server/.env to enable AI analysis.',
      noKey: true,
    });
  }

  const { businessProfile, documents } = req.body;

  if (!businessProfile) {
    return res.status(400).json({ error: 'businessProfile is required.' });
  }

  const isStartup = businessProfile.businessStage === 'startup';
  const docList = Array.isArray(documents) && documents.length > 0
    ? documents.map(d => `- ${d.name} (${d.category || 'unclassified'}, ${Math.round(d.size / 1024)}KB)`).join('\n')
    : 'No documents uploaded.';

  const systemPrompt =
    `You are a business analyst AI for MUSE, an AI marketing studio. ` +
    `Analyse the provided business profile and document list, then return a JSON object with exactly these fields:\n` +
    `{\n` +
    `  "confirmedFacts": [{ "label": string, "value": string, "source": "extracted" | "manual" }],\n` +
    `  "suggestions": [string],\n` +
    `  "baseline": object | null\n` +
    `}\n\n` +
    `Rules:\n` +
    `- confirmedFacts: extract verifiable facts from the profile. Label each clearly.\n` +
    `- suggestions: 3-5 marketing suggestions based on the profile. Be specific.\n` +
    `- baseline: ${isStartup ? 'Create a realistic launch baseline with estimated KPI targets for a new business of this type and budget. Clearly label it as projected, not historical.' : 'Set to null.'}\n` +
    `- Do not invent specific revenue figures or claim integrations are live.\n` +
    `- Return only valid JSON, no markdown fences.`;

  const userMessage =
    `Business Profile:\n` +
    `Name: ${businessProfile.businessName || 'Not provided'}\n` +
    `Stage: ${businessProfile.businessStage || 'Not provided'}\n` +
    `Industry: ${businessProfile.industry || 'Not provided'}\n` +
    `Description: ${businessProfile.description || 'Not provided'}\n` +
    `Location: ${JSON.stringify(businessProfile.location || {})}\n` +
    `Target Market: ${businessProfile.targetMarket || 'Not provided'}\n` +
    `Products/Services: ${businessProfile.productsServices || 'Not provided'}\n` +
    `Budget Range: ${businessProfile.budgetRange || 'Not provided'}\n` +
    `Goals: ${(businessProfile.primaryGoals || []).join(', ') || 'Not provided'}\n\n` +
    `Uploaded Documents:\n${docList}`;

  let agnesRes;
  try {
    agnesRes = await fetch(`${AGNES_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        max_tokens: 1200,
        temperature: 0.3,
      }),
    });
  } catch (networkErr) {
    console.error('[agnes/analyze] Network error:', networkErr.message);
    return res.status(502).json({ error: `Could not reach Agnes AI: ${networkErr.message}` });
  }

  let payload;
  try { payload = await agnesRes.json(); }
  catch { return res.status(502).json({ error: 'Agnes AI returned an unreadable response.' }); }

  if (!agnesRes.ok) {
    const detail = payload?.error?.message || JSON.stringify(payload);
    return res.status(agnesRes.status).json({ error: `Agnes AI error (${agnesRes.status}): ${detail}` });
  }

  const rawText = payload?.choices?.[0]?.message?.content || '';
  let parsed;
  try {
    // Strip any accidental markdown fences
    const clean = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(clean);
  } catch {
    return res.status(502).json({
      error: 'Agnes AI returned analysis in an unexpected format.',
      raw: rawText.slice(0, 500),
    });
  }

  return res.json({
    confirmedFacts: Array.isArray(parsed.confirmedFacts) ? parsed.confirmedFacts : [],
    suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
    baseline: parsed.baseline || null,
  });
});

/**
 * POST /api/generate-copy
 *
 * Generates campaign copy for one language variant while treating the
 * lockedIntent as inviolable constraints.
 *
 * Body:
 *   lockedIntent  — snapshot of the user's original brief (see CampaignContext)
 *   language      — e.g. "English", "Hindi", "Tamil"
 *   businessProfile — optional business profile object for brand-voice context
 *
 * Returns:
 *   { copy: { headline, subheadline, body, cta, subject }, violations: [] }
 *
 * violations is an array of { field, expected, found, severity } objects
 * detected by the backend before returning to the client. The client also
 * runs its own validation pass.
 *
 * The backend enforces constraints in two ways:
 *   1. Prompt engineering — locked terms are listed explicitly as MUST-INCLUDE
 *      and MUST-NOT-CHANGE directives.
 *   2. Structural validation — the response JSON is checked for obvious
 *      contradictions (e.g. a different price or product name appearing).
 */
app.post('/api/generate-copy', async (req, res) => {
  const apiKey = env('AGNES_API_KEY');

  if (!apiKey) {
    return res.status(503).json({
      error: 'AGNES_API_KEY is not configured. Add it to server/.env and restart.',
    });
  }

  const {
    lockedIntent,
    language = 'English',
    businessProfile,
    correctionHint,
    weatherContext,   // optional — from Part 2 weather integration
  } = req.body;

  if (!lockedIntent) {
    return res.status(400).json({ error: 'lockedIntent is required.' });
  }

  if (!lockedIntent.objective || lockedIntent.objective.trim().length < 5) {
    return res.status(400).json({ error: 'lockedIntent.objective must be at least 5 characters.' });
  }

  // ── Validate weather context freshness ────────────────────────────────────
  // Weather is only used when explicitly provided, valid, and fresh.
  // Stale data (>30 minutes) is rejected with a specific error so the frontend
  // can offer the user a choice: refresh or continue without weather.
  const WEATHER_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes
  let verifiedWeather = null;
  let weatherRejectedReason = null;

  if (weatherContext) {
    const fetchedAt = weatherContext.fetchedAt ? new Date(weatherContext.fetchedAt).getTime() : 0;
    const ageMs = Date.now() - fetchedAt;

    if (!fetchedAt) {
      weatherRejectedReason = 'Weather data is missing a fetch timestamp and cannot be verified.';
    } else if (ageMs > WEATHER_MAX_AGE_MS) {
      const ageMin = Math.round(ageMs / 60000);
      weatherRejectedReason = `Weather data is ${ageMin} minutes old (limit: 30 minutes). Refresh to use contextual generation.`;
    } else if (!weatherContext.temperature || !weatherContext.condition) {
      weatherRejectedReason = 'Weather data is incomplete — temperature or condition is missing.';
    } else {
      verifiedWeather = weatherContext;
    }
  }

  // If the frontend explicitly requested weather context but it was rejected,
  // return an error rather than silently continuing without it.
  if (weatherContext && !verifiedWeather) {
    return res.status(400).json({
      error: weatherRejectedReason,
      code: 'WEATHER_STALE',
    });
  }

  // ── Build the constraint block ─────────────────────────────────────────────
  // Each constraint is an explicit directive injected into the system prompt.
  const constraints = [];

  if (lockedIntent.product?.trim())
    constraints.push(`PRODUCT: "${lockedIntent.product.trim()}" — use this exact product/service name, do not substitute synonyms`);
  if (lockedIntent.offer?.trim())
    constraints.push(`OFFER: "${lockedIntent.offer.trim()}" — reproduce this offer and all numeric values exactly, do not change amounts`);
  if (lockedIntent.audience?.trim())
    constraints.push(`AUDIENCE: "${lockedIntent.audience.trim()}" — write specifically for this audience`);
  if (lockedIntent.cta?.trim())
    constraints.push(`CTA: The call-to-action button text must closely match "${lockedIntent.cta.trim()}" — keep the same meaning and key words`);
  if (lockedIntent.startDate?.trim() || lockedIntent.endDate?.trim()) {
    const dateRange = [lockedIntent.startDate, lockedIntent.endDate].filter(Boolean).join(' to ');
    constraints.push(`DATES: Campaign runs ${dateRange} — only reference these dates, do not invent others`);
  }
  if (lockedIntent.tone?.trim())
    constraints.push(`TONE: Write in a ${lockedIntent.tone.trim()} tone throughout`);
  if (lockedIntent.requiredWording?.trim())
    constraints.push(`REQUIRED WORDING: Include this phrase verbatim somewhere in the copy: "${lockedIntent.requiredWording.trim()}"`);
  if (lockedIntent.explicitConstraints?.trim())
    constraints.push(`EXPLICIT OWNER INSTRUCTIONS (highest priority — override everything else if there is a conflict): ${lockedIntent.explicitConstraints.trim()}`);

  // If the caller is retrying after detected violations, append a correction directive.
  if (correctionHint?.trim()) {
    constraints.push(`CORRECTION REQUIRED: The previous attempt violated these constraints — fix them now: ${correctionHint.trim()}`);
  }

  const constraintBlock = constraints.length > 0
    ? `\n\nLOCKED CONSTRAINTS — honour every one of these without exception:\n${constraints.map(c => `• ${c}`).join('\n')}`
    : '';

  // ── Business profile context ────────────────────────────────────────────────
  const profileBlock = businessProfile
    ? `\n\nBusiness context (for brand voice only — do not invent facts):\n` +
      [
        businessProfile.businessName ? `Business: ${businessProfile.businessName}` : null,
        businessProfile.industry ? `Industry: ${businessProfile.industry}` : null,
        businessProfile.description ? `About: ${businessProfile.description}` : null,
        businessProfile.targetMarket ? `Target market: ${businessProfile.targetMarket}` : null,
      ].filter(Boolean).join('\n')
    : '';

  // ── Weather context block ──────────────────────────────────────────────────
  // Injected only when verified fresh weather data was supplied.
  //
  // STRICT INSTRUCTIONS passed to Agnes:
  //   - Weather is optional context, not a fact to state as current.
  //   - Use it only when it genuinely improves the copy for this product.
  //   - Never state the temperature as "current" unless the data is fresh.
  //   - Never invent urgency, business facts, or product availability.
  //   - The locked constraints above always take priority over weather context.
  //   - Do not mechanically insert temperature into every piece of copy.
  //   - If the weather is irrelevant to the product, omit it entirely.
  let weatherBlock = '';
  if (verifiedWeather) {
    const loc = verifiedWeather.location;
    const locationStr = [loc.name, loc.admin1, loc.country].filter(Boolean).join(', ');
    const ageMin = Math.round((Date.now() - new Date(verifiedWeather.fetchedAt).getTime()) / 60000);
    const obsStr = verifiedWeather.observedAt
      ? ` (observed at ${verifiedWeather.observedAt} local time)`
      : '';

    weatherBlock =
      `\n\nWEATHER CONTEXT — optional, use only if genuinely relevant to the campaign:\n` +
      `Location: ${locationStr}\n` +
      `Conditions: ${verifiedWeather.condition}, ${verifiedWeather.temperature}${verifiedWeather.units.temperature}` +
      `, feels like ${verifiedWeather.apparentTemperature}${verifiedWeather.units.temperature}` +
      (verifiedWeather.humidity !== null ? `, humidity ${verifiedWeather.humidity}%` : '') +
      (verifiedWeather.precipitation > 0 ? `, precipitation ${verifiedWeather.precipitation}mm` : '') +
      `${obsStr} — data is ${ageMin} minute${ageMin !== 1 ? 's' : ''} old\n\n` +
      `WEATHER USAGE RULES (mandatory):\n` +
      `• Use weather only when it is directly relevant to the product or offer.\n` +
      `• Do not state the temperature as "current" — describe conditions instead (e.g. "warm weather", "the heat").\n` +
      `• Do not invent urgency, deadlines, availability or business facts.\n` +
      `• Do not mention weather if it is irrelevant to the product (e.g. digital services, gift cards).\n` +
      `• The locked constraints above always override weather context.\n` +
      `• If weather context would require changing the product, offer, audience or CTA, ignore the weather.`;
  }

  // ── System prompt ───────────────────────────────────────────────────────────
  // Keep the schema comment-free and terse to leave maximum output tokens for
  // the actual copy values. Agnes has a short completion budget.
  const systemPrompt =
    `You are Sage, a marketing copywriter for small businesses. ` +
    `Output must be entirely in ${language}. ` +
    `Reply with ONLY this JSON — no markdown fences, no extra text:\n` +
    `{"headline":"<10 words>","subheadline":"<20 words>","body":"<2 sentences max>","cta":"<3 words>","subject":"<10 words>"}` +
    constraintBlock +
    profileBlock +
    weatherBlock;

  const userMessage =
    `Campaign: ${lockedIntent.campaignName || 'Untitled'}\n` +
    `Objective: ${lockedIntent.objective}\n` +
    (lockedIntent.product ? `Product: ${lockedIntent.product}\n` : '') +
    (lockedIntent.offer ? `Offer: ${lockedIntent.offer}\n` : '') +
    (lockedIntent.audience ? `Audience: ${lockedIntent.audience}\n` : '') +
    (lockedIntent.requiredWording ? `Required phrase: ${lockedIntent.requiredWording}\n` : '');

  // ── Helper: call Agnes and parse JSON copy ─────────────────────────────────
  async function callAgnes(systemPromptText, userMessageText) {
    let agnesRes;
    try {
      agnesRes = await fetch(`${AGNES_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: DEFAULT_MODEL,
          messages: [
            { role: 'system', content: systemPromptText },
            { role: 'user', content: userMessageText },
          ],
          max_tokens: 900,
          temperature: 0.5,
        }),
      });
    } catch (networkErr) {
      return { error: `Could not reach Agnes AI: ${networkErr.message}`, status: 502 };
    }

    let payload;
    try { payload = await agnesRes.json(); }
    catch { return { error: 'Agnes AI returned an unreadable response.', status: 502 }; }

    if (!agnesRes.ok) {
      const detail = payload?.error?.message || JSON.stringify(payload);
      console.error('[generate-copy] API error:', agnesRes.status, detail);
      return { error: `Agnes AI error (HTTP ${agnesRes.status}): ${detail}`, status: agnesRes.status };
    }

    const rawText = payload?.choices?.[0]?.message?.content || '';
    let copy;
    try {
      // Strip markdown fences (Agnes sometimes wraps JSON in ```json ... ```)
      // Also handles truncated fences where the closing ``` is missing.
      let clean = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      // Agnes sometimes truncates mid-response (short completion budget).
      // Strategy: try parsing as-is first. If that fails, try recovering
      // a partial JSON by trimming the last incomplete field and closing.
      let parsed = null;
      try {
        parsed = JSON.parse(clean);
      } catch {
        // Recovery: find the last complete key-value pair.
        // A complete value is one followed by a comma (or, for the last field, by "}").
        // Walk backwards from end to find the last comma separating top-level fields.
        // We truncate there and add the closing brace.
        const lastCompleteComma = (() => {
          // Find commas at depth 1 (top-level object separator)
          let depth = 0;
          let lastCommaAtDepth1 = -1;
          for (let i = 0; i < clean.length; i++) {
            const ch = clean[i];
            if (ch === '{' || ch === '[') depth++;
            else if (ch === '}' || ch === ']') depth--;
            else if (ch === ',' && depth === 1) lastCommaAtDepth1 = i;
          }
          return lastCommaAtDepth1;
        })();

        if (lastCompleteComma > 0) {
          const recovered = clean.slice(0, lastCompleteComma) + '\n}';
          try {
            parsed = JSON.parse(recovered);
          } catch {
            parsed = null;
          }
        }
      }

      if (!parsed) {
        console.error('[generate-copy] JSON parse failed. Raw:', clean.slice(0, 200));
        return { error: 'Agnes AI returned copy in an unexpected format. Please regenerate.', status: 502 };
      }
      copy = parsed;
    } catch (outerErr) {
      console.error('[generate-copy] Unexpected parse error:', outerErr.message);
      return { error: 'Agnes AI returned copy in an unexpected format. Please regenerate.', status: 502 };
    }

    const REQUIRED = ['headline', 'subheadline', 'body', 'cta', 'subject'];
    for (const field of REQUIRED) {
      if (!copy[field] || typeof copy[field] !== 'string') copy[field] = '';
    }
    return { copy };
  }

  // ── First generation attempt ───────────────────────────────────────────────
  let result = await callAgnes(systemPrompt, userMessage);
  if (result.error) {
    return res.status(result.status || 502).json({ error: result.error });
  }
  let copy = result.copy;

  // ── Constraint validation ───────────────────────────────────────────────────
  // Deterministic checks on the generated copy.
  // These are best-effort heuristics — they catch obvious substitutions and
  // omissions. Semantic correctness cannot be fully guaranteed.
  function validateCopy(copy, intent) {
    const violations = [];
    const copyText = Object.values(copy).join(' ').toLowerCase();

    // 1. Offer: all numeric values in the locked offer must appear in the copy
    if (intent.offer?.trim()) {
      const offerNumbers = intent.offer.match(/\d+/g) || [];
      for (const num of offerNumbers) {
        if (!copyText.includes(num)) {
          violations.push({
            field: 'offer',
            expected: intent.offer,
            found: `Numeric value "${num}" not found in generated copy`,
            severity: 'error',
          });
          break;
        }
      }
    }

    // 2. Product: significant words (>3 chars) from the product name must appear
    if (intent.product?.trim()) {
      const productWords = intent.product.trim().toLowerCase().split(/\s+/).filter(w => w.length > 3);
      if (productWords.length > 0) {
        const missingWords = productWords.filter(w => !copyText.includes(w));
        // Flag only when more than half the significant words are missing
        if (missingWords.length > Math.floor(productWords.length / 2)) {
          violations.push({
            field: 'product',
            expected: intent.product,
            found: `Key product terms missing: ${missingWords.join(', ')}`,
            severity: 'warning',
          });
        }
      }
    }

    // 3. CTA: key words from the locked CTA should appear in the generated cta field.
    //    We use word-level matching rather than strict verbatim to allow minor
    //    inflection differences (e.g. "Shop Now" vs "shop now").
    if (intent.cta?.trim()) {
      const lockedWords = intent.cta.trim().toLowerCase().split(/\s+/).filter(w => w.length > 1);
      const generatedCTA = copy.cta.toLowerCase();
      const missingCtaWords = lockedWords.filter(w => !generatedCTA.includes(w));
      if (missingCtaWords.length > 0 && lockedWords.length > 0) {
        violations.push({
          field: 'cta',
          expected: intent.cta,
          found: copy.cta || '(empty)',
          severity: 'error',
        });
      }
    }

    // 4. Required wording: verbatim phrase must appear somewhere in the copy
    if (intent.requiredWording?.trim()) {
      const phrase = intent.requiredWording.trim().toLowerCase();
      if (!copyText.includes(phrase)) {
        violations.push({
          field: 'requiredWording',
          expected: intent.requiredWording,
          found: 'Required phrase not found in generated copy',
          severity: 'error',
        });
      }
    }

    return violations;
  }

  let violations = validateCopy(copy, lockedIntent);

  // ── Auto-retry with correction hint (single attempt) ──────────────────────
  // If error-severity violations are found on the first attempt, and this is
  // not already a caller-supplied retry, automatically retry once with a
  // correction directive appended to the system prompt.
  // We never retry more than once to avoid loops.
  const errorViolations = violations.filter(v => v.severity === 'error');
  if (errorViolations.length > 0 && !correctionHint) {
    const hint = errorViolations
      .map(v => `${v.field}: expected "${v.expected}", got "${v.found}"`)
      .join('; ');

    const correctionConstraint =
      `\n• CORRECTION REQUIRED: Your previous output violated these locked constraints — fix them now: ${hint}`;

    const correctedSystemPrompt = systemPrompt + correctionConstraint;
    const retryResult = await callAgnes(correctedSystemPrompt, userMessage);
    if (!retryResult.error) {
      const retryViolations = validateCopy(retryResult.copy, lockedIntent);
      // Use the retry result if it has fewer or equal violations
      if (retryViolations.length <= violations.length) {
        copy = retryResult.copy;
        violations = retryViolations;
      }
    }
    // If retry also failed or produced more violations, use original result
  }

  return res.json({
    copy,
    violations,
    // Let the frontend know whether weather context was included in this generation.
    // This is used to show a badge on the generated copy card.
    weatherUsed: verifiedWeather
      ? {
          location: verifiedWeather.location.name +
            (verifiedWeather.location.admin1 ? ', ' + verifiedWeather.location.admin1 : ''),
          condition: verifiedWeather.condition,
          temperature: `${verifiedWeather.temperature}${verifiedWeather.units.temperature}`,
          observedAt: verifiedWeather.observedAt,
        }
      : null,
  });
});

// ─── WMO Weather Interpretation Codes → human-readable descriptions ──────────
// Source: https://open-meteo.com/en/docs — WMO Weather interpretation codes (WW)
const WMO_DESCRIPTIONS = {
  0:  'Clear sky',
  1:  'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Foggy', 48: 'Depositing rime fog',
  51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
  56: 'Light freezing drizzle', 57: 'Heavy freezing drizzle',
  61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
  66: 'Light freezing rain', 67: 'Heavy freezing rain',
  71: 'Slight snowfall', 73: 'Moderate snowfall', 75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
  85: 'Slight snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail',
};

/**
 * GET /api/weather?location=<text>&units=metric|imperial
 *
 * 1. Geocodes the provided location string via Open-Meteo's geocoding API.
 *    (Nominatim-backed, free, no key required.)
 * 2. If multiple candidates are found, returns them for the user to choose from
 *    rather than silently selecting one.
 * 3. Fetches current weather for the resolved coordinates.
 * 4. Returns a normalised weather context object.
 *
 * We never use the user's browser location — the location must be supplied explicitly.
 * We never fabricate or cache weather data.
 *
 * Response shapes:
 *   { status: 'ok', weather: WeatherContext }
 *   { status: 'ambiguous', candidates: GeoCandidate[] }
 *   { status: 'not_found' }
 *   { status: 'error', message: string }
 *
 * WeatherContext:
 *   {
 *     location: { name, admin1, country, latitude, longitude, timezone },
 *     temperature: number,        // in requested units (default Celsius)
 *     apparentTemperature: number,
 *     humidity: number,           // percent
 *     weatherCode: number,        // WMO code
 *     condition: string,          // human-readable from WMO table
 *     windSpeed: number,          // km/h (metric) or mph (imperial)
 *     precipitation: number,      // mm
 *     units: { temperature: '°C'|'°F', windSpeed: 'km/h'|'mph' },
 *     observedAt: string,         // ISO datetime from Open-Meteo (local time)
 *     fetchedAt: string,          // ISO datetime on this server
 *   }
 *
 * GeoCandidate:
 *   { id, name, admin1, country, latitude, longitude }
 */
app.get('/api/weather', async (req, res) => {
  const { location, units = 'metric', lat, lon, locationName } = req.query;

  // ── Validate input ─────────────────────────────────────────────────────────
  if (!location && !(lat && lon)) {
    return res.status(400).json({
      status: 'error',
      message: 'Provide a ?location=<city> query parameter, or both ?lat= and ?lon= with ?locationName=.',
    });
  }

  const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
  const TIMEOUT_MS = 8000;

  // ── Helper: fetch with timeout ─────────────────────────────────────────────
  async function fetchWithTimeout(url, ms = TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const r = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      return r;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new Error('Request timed out after 8 seconds.');
      throw err;
    }
  }

  // ── Step 1: Geocode (skip if lat/lon supplied directly) ────────────────────
  let resolvedLat, resolvedLon, resolvedMeta;

  if (lat && lon) {
    // Caller already picked a candidate — use coordinates directly
    resolvedLat = parseFloat(lat);
    resolvedLon = parseFloat(lon);
    resolvedMeta = {
      name: locationName || 'Selected location',
      admin1: req.query.admin1 || '',
      country: req.query.country || '',
      latitude: resolvedLat,
      longitude: resolvedLon,
      timezone: null, // will be returned by weather API
    };
  } else {
    const geoQuery = location.trim();
    if (geoQuery.length < 2) {
      return res.status(400).json({ status: 'error', message: 'Location must be at least 2 characters.' });
    }

    let geoRes;
    try {
      geoRes = await fetchWithTimeout(
        `${GEOCODE_URL}?name=${encodeURIComponent(geoQuery)}&count=6&language=en&format=json`
      );
    } catch (err) {
      return res.status(502).json({ status: 'error', message: `Geocoding service unreachable: ${err.message}` });
    }

    let geoData;
    try { geoData = await geoRes.json(); }
    catch { return res.status(502).json({ status: 'error', message: 'Geocoding service returned an unreadable response.' }); }

    if (!geoRes.ok) {
      return res.status(502).json({ status: 'error', message: `Geocoding service error (HTTP ${geoRes.status}).` });
    }

    const candidates = (geoData.results || []).map(r => ({
      id: r.id,
      name: r.name,
      admin1: r.admin1 || '',
      country: r.country || '',
      latitude: r.latitude,
      longitude: r.longitude,
      population: r.population || null,
    }));

    if (candidates.length === 0) {
      return res.json({ status: 'not_found' });
    }

    // If there is exactly one result, use it directly.
    // If multiple results exist and the top result is a near-exact name match
    // with substantially higher population, use it automatically.
    // Otherwise, return all candidates for the user to choose.
    if (candidates.length === 1) {
      const c = candidates[0];
      resolvedLat = c.latitude;
      resolvedLon = c.longitude;
      resolvedMeta = c;
    } else {
      // Check if top result is unambiguous: same name (case-insensitive) and
      // population at least 5× larger than second result (well-known city).
      const top = candidates[0];
      const second = candidates[1];
      const nameMatches = top.name.toLowerCase() === geoQuery.toLowerCase();
      const popDominant = top.population && second.population
        ? top.population >= second.population * 5
        : false;

      if (nameMatches && popDominant) {
        resolvedLat = top.latitude;
        resolvedLon = top.longitude;
        resolvedMeta = top;
      } else {
        // Ambiguous — return candidates list without fetching weather
        return res.json({ status: 'ambiguous', candidates });
      }
    }
  }

  // ── Step 2: Fetch current weather ──────────────────────────────────────────
  const tempUnit = units === 'imperial' ? 'fahrenheit' : 'celsius';
  const windUnit = units === 'imperial' ? 'mph' : 'kmh';

  const weatherParams = new URLSearchParams({
    latitude:  resolvedLat,
    longitude: resolvedLon,
    current:   'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation',
    temperature_unit: tempUnit,
    wind_speed_unit:  windUnit,
    timezone:  'auto',
    forecast_days: '1',
  });

  let weatherRes;
  try {
    weatherRes = await fetchWithTimeout(`${WEATHER_URL}?${weatherParams}`);
  } catch (err) {
    return res.status(502).json({ status: 'error', message: `Weather service unreachable: ${err.message}` });
  }

  let weatherData;
  try { weatherData = await weatherRes.json(); }
  catch { return res.status(502).json({ status: 'error', message: 'Weather service returned an unreadable response.' }); }

  if (!weatherRes.ok) {
    const detail = weatherData?.reason || `HTTP ${weatherRes.status}`;
    return res.status(502).json({ status: 'error', message: `Weather service error: ${detail}` });
  }

  const curr = weatherData.current;
  const currUnits = weatherData.current_units;

  if (!curr || curr.temperature_2m === undefined) {
    return res.status(502).json({ status: 'error', message: 'Weather service returned incomplete data.' });
  }

  // ── Step 3: Normalise and return ───────────────────────────────────────────
  const weatherCode = curr.weather_code ?? 0;

  return res.json({
    status: 'ok',
    weather: {
      location: {
        name:      resolvedMeta.name,
        admin1:    resolvedMeta.admin1,
        country:   resolvedMeta.country,
        latitude:  resolvedLat,
        longitude: resolvedLon,
        timezone:  weatherData.timezone || resolvedMeta.timezone || null,
      },
      temperature:         Math.round(curr.temperature_2m * 10) / 10,
      apparentTemperature: Math.round(curr.apparent_temperature * 10) / 10,
      humidity:            curr.relative_humidity_2m ?? null,
      weatherCode,
      condition:           WMO_DESCRIPTIONS[weatherCode] || `Code ${weatherCode}`,
      windSpeed:           Math.round(curr.wind_speed_10m * 10) / 10,
      precipitation:       curr.precipitation ?? 0,
      units: {
        temperature: currUnits?.temperature_2m || (units === 'imperial' ? '°F' : '°C'),
        // Open-Meteo returns "mp/h" for imperial — normalise to standard "mph"
        windSpeed: (currUnits?.wind_speed_10m || '').replace('mp/h', 'mph') || (units === 'imperial' ? 'mph' : 'km/h'),
      },
      observedAt: curr.time || null,      // local time from Open-Meteo
      fetchedAt:  new Date().toISOString(),
    },
  });
});

app.listen(PORT, () => {
  const hasKey = Boolean(env('AGNES_API_KEY'));
  console.log(`\n🚀  MUSE backend  →  http://localhost:${PORT}`);
  console.log(`   Agnes AI:  ${hasKey ? '✅  AGNES_API_KEY loaded' : '⚠️   AGNES_API_KEY not set — add it to server/.env'}`);
  console.log(`   Model:     ${DEFAULT_MODEL}\n`);
});
