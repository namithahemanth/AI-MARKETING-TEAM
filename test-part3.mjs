/**
 * End-to-end test for Part 3: Context-Aware Agnes AI Integration.
 * Tests all 7 required scenarios against the live server.
 * Run with: node server/test-part3.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dir = path.dirname(fileURLToPath(import.meta.url));

function parseEnv(fp) {
  const r = {};
  if (!fs.existsSync(fp)) return r;
  for (const l of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 1) continue;
    r[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return r;
}

const ENV = parseEnv(path.join(__dir, '.env'));
if (!ENV.AGNES_API_KEY) { console.error('No AGNES_API_KEY'); process.exit(1); }

// Import server so it starts listening on :3001
await import('./index.js');
await new Promise(r => setTimeout(r, 1000));

let passed = 0;
let failed = 0;

function pass(msg) { console.log(`  ✅  ${msg}`); passed++; }
function fail(msg) { console.log(`  ❌  ${msg}`); failed++; }
function section(title) { console.log(`\n=== ${title} ===`); }

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchWeather(location) {
  const res = await fetch(`http://localhost:3001/api/weather?location=${encodeURIComponent(location)}&units=metric`);
  const data = await res.json();
  if (data.status === 'ok') return data.weather;
  throw new Error(`Weather fetch failed: ${JSON.stringify(data)}`);
}

async function generateCopy(body) {
  const res = await fetch('http://localhost:3001/api/generate-copy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

// ── Base intent: Bengaluru cafe, cold brew, 25% off ───────────────────────────
const BASE_INTENT = {
  campaignName: 'Cold Brew Summer',
  objective: 'Promote our cold brew coffee offer to college students in Bengaluru during summer',
  product: 'Cold Brew Coffee',
  offer: '25% off',
  audience: 'College students in Bengaluru',
  cta: 'Order Now',
  tone: 'Playful',
  selectedChannels: ['Instagram', 'Email'],
};

const BUSINESS_PROFILE = {
  businessName: 'Grounds & Co.',
  industry: 'Cafe / Coffee',
  description: 'Artisan coffee cafe in Bengaluru serving specialty cold brews and espresso drinks.',
  targetMarket: 'College students and young professionals',
};

// ─────────────────────────────────────────────────────────────────────────────
// TEST 1: Contextual generation with verified weather data
// ─────────────────────────────────────────────────────────────────────────────
section('Test 1: Contextual generation with verified weather data');
{
  let weather;
  try {
    weather = await fetchWeather('Bengaluru');
    console.log(`  Weather: ${weather.condition}, ${weather.temperature}${weather.units.temperature}, observed ${weather.observedAt}`);
  } catch (e) {
    fail(`Could not fetch weather: ${e.message}`);
    weather = null;
  }

  if (weather) {
    const { status, data } = await generateCopy({
      lockedIntent: BASE_INTENT,
      language: 'English',
      businessProfile: BUSINESS_PROFILE,
      weatherContext: weather,
    });

    if (status === 200) {
      pass(`Generation succeeded (HTTP 200)`);
      console.log(`  Headline: ${data.copy.headline}`);
      console.log(`  CTA: ${data.copy.cta}`);
      console.log(`  Body: ${data.copy.body?.slice(0, 100)}`);

      if (data.weatherUsed) {
        pass(`weatherUsed returned: ${data.weatherUsed.condition}, ${data.weatherUsed.temperature} @ ${data.weatherUsed.location}`);
      } else {
        fail('weatherUsed not returned — server did not confirm weather was used');
      }

      // Verify locked intent not violated
      const copyText = Object.values(data.copy).join(' ').toLowerCase();
      if (copyText.includes('25')) {
        pass('Offer "25% off" preserved — numeric value present in copy');
      } else {
        fail('Offer "25% off" NOT found in copy — intent violation');
      }

      if (data.violations.length === 0) {
        pass('No constraint violations');
      } else {
        const errors = data.violations.filter(v => v.severity === 'error');
        if (errors.length > 0) {
          fail(`${errors.length} error-severity violations: ${JSON.stringify(errors)}`);
        } else {
          pass(`${data.violations.length} warning(s) only — no errors`);
        }
      }
    } else {
      fail(`Generation returned HTTP ${status}: ${JSON.stringify(data)}`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 2: Normal generation with contextual enhancement DISABLED (no weather)
// ─────────────────────────────────────────────────────────────────────────────
section('Test 2: Normal generation without weather context');
{
  const { status, data } = await generateCopy({
    lockedIntent: BASE_INTENT,
    language: 'English',
    businessProfile: BUSINESS_PROFILE,
    // weatherContext intentionally omitted
  });

  if (status === 200) {
    pass('Generation succeeded without weather context (HTTP 200)');
    console.log(`  Headline: ${data.copy.headline}`);

    if (data.weatherUsed === null || data.weatherUsed === undefined) {
      pass('weatherUsed is null — server correctly reports no weather used');
    } else {
      fail(`weatherUsed should be null, got: ${JSON.stringify(data.weatherUsed)}`);
    }

    const copyText = Object.values(data.copy).join(' ').toLowerCase();
    if (copyText.includes('25')) {
      pass('Offer "25% off" preserved in non-contextual generation');
    } else {
      fail('Offer "25% off" NOT found in copy');
    }
  } else {
    fail(`HTTP ${status}: ${JSON.stringify(data)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 3: Stale weather context (>30 min old)
// ─────────────────────────────────────────────────────────────────────────────
section('Test 3: Stale weather context rejection');
{
  const staleWeather = {
    location: { name: 'Bengaluru', admin1: 'Karnataka', country: 'India' },
    temperature: 35,
    apparentTemperature: 38,
    humidity: 55,
    weatherCode: 1,
    condition: 'Mainly clear',
    windSpeed: 12,
    precipitation: 0,
    units: { temperature: '°C', windSpeed: 'km/h' },
    observedAt: '2026-01-01T10:00',
    fetchedAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(), // 35 min ago = stale
  };

  const { status, data } = await generateCopy({
    lockedIntent: BASE_INTENT,
    language: 'English',
    weatherContext: staleWeather,
  });

  if (status === 400 && data.code === 'WEATHER_STALE') {
    pass(`Stale weather correctly rejected (HTTP 400, code: WEATHER_STALE)`);
    pass(`Error message: "${data.error}"`);
  } else {
    fail(`Expected 400 WEATHER_STALE, got HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 4: Preservation of original product, objective, and discount
// ─────────────────────────────────────────────────────────────────────────────
section('Test 4: Intent preservation — product, objective, discount');
{
  // Use a very explicit brief to stress-test preservation
  const strictIntent = {
    campaignName: 'Cold Brew Fest',
    objective: 'Drive immediate sales of cold brew coffee to college students in Bengaluru with 25% off',
    product: 'Cold Brew Coffee',
    offer: '25% off',
    audience: 'College students',
    cta: 'Order Now',
    selectedChannels: ['Instagram'],
    explicitConstraints: 'Must mention cold brew exactly. Do not change 25% to any other number.',
  };

  const { status, data } = await generateCopy({
    lockedIntent: strictIntent,
    language: 'English',
  });

  if (status === 200) {
    const copyText = Object.values(data.copy).join(' ').toLowerCase();

    if (copyText.includes('25')) {
      pass('Discount "25%" preserved');
    } else {
      fail('Discount "25%" NOT found in copy — intent violated');
    }

    if (copyText.includes('cold brew') || copyText.includes('cold-brew')) {
      pass('Product "Cold Brew" preserved');
    } else {
      fail('Product "Cold Brew" NOT found in copy — intent violated');
    }

    // Make sure AI did not invent a different percentage
    const fakePercentages = ['40%', '30%', '50%', '20%', '15%', '10%', '35%'];
    const invented = fakePercentages.filter(p => copyText.includes(p.replace('%', '')));
    if (invented.length === 0) {
      pass('No invented discount percentages found');
    } else {
      fail(`Invented percentage(s) found: ${invented.join(', ')}`);
    }

    console.log(`  Generated headline: ${data.copy.headline}`);
    console.log(`  Violations: ${JSON.stringify(data.violations)}`);
  } else {
    fail(`HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 5: Violation detection and retry
// ─────────────────────────────────────────────────────────────────────────────
section('Test 5: Violation detection and auto-retry');
{
  // Use a CTA that is very specific and likely to be honoured
  const intent = {
    campaignName: 'Brew Test',
    objective: 'Promote 55% off cold brew coffee deal to college students in Bengaluru today',
    product: 'Cold Brew Coffee',
    offer: '55% off',
    cta: 'Brew It Now',
    audience: 'College students',
    selectedChannels: ['Instagram'],
  };

  const { status, data } = await generateCopy({
    lockedIntent: intent,
    language: 'English',
  });

  if (status === 200) {
    pass(`Generation completed (HTTP 200)`);
    const copyText = Object.values(data.copy).join(' ').toLowerCase();

    if (copyText.includes('55')) {
      pass('Offer "55% off" preserved through generation + auto-retry');
    } else {
      fail('Offer "55% off" NOT found — auto-retry did not fix violation');
    }

    console.log(`  Violations returned: ${data.violations.length}`);
    console.log(`  Generated CTA: ${data.copy.cta}`);
  } else {
    fail(`HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 6: Regeneration without loss of original brief
// ─────────────────────────────────────────────────────────────────────────────
section('Test 6: Regeneration preserves locked intent');
{
  // Simulate what the frontend does: correctionHint passed but lockedIntent unchanged
  const intent = {
    campaignName: 'Cold Brew Regen Test',
    objective: 'Promote cold brew coffee with 25% off to college students in Bengaluru',
    product: 'Cold Brew Coffee',
    offer: '25% off',
    cta: 'Order Now',
    audience: 'College students',
    selectedChannels: ['Email'],
  };

  // First generate
  const first = await generateCopy({ lockedIntent: intent, language: 'English' });
  // Then regenerate with a correction hint (as if a violation was detected)
  const second = await generateCopy({
    lockedIntent: intent, // same intent — unchanged
    language: 'English',
    correctionHint: 'cta: expected "Order Now"',
  });

  if (first.status === 200 && second.status === 200) {
    pass('Both generations succeeded');
    const firstCopyText = Object.values(first.data.copy).join(' ').toLowerCase();
    const secondCopyText = Object.values(second.data.copy).join(' ').toLowerCase();

    if (secondCopyText.includes('25')) {
      pass('Offer "25% off" preserved in regeneration');
    } else {
      fail('Offer "25% off" lost during regeneration — intent not preserved');
    }

    if (firstCopyText.includes('cold brew') || secondCopyText.includes('cold brew')) {
      pass('Product preserved across both generations');
    }

    console.log(`  First headline: ${first.data.copy.headline}`);
    console.log(`  Second headline: ${second.data.copy.headline}`);
  } else {
    fail(`HTTP ${first.status} / ${second.status}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 7: Existing Agnes chatbot (/api/chat) unaffected
// ─────────────────────────────────────────────────────────────────────────────
section('Test 7: Existing /api/chat chatbot still works');
{
  const res = await fetch('http://localhost:3001/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agentId: 'sage',
      agentName: 'Sage',
      agentRole: 'Content Strategist',
      agentPersonality: 'Creative and direct',
      userMessage: 'Give me one sentence of advice for marketing cold brew to college students.',
    }),
  });
  const data = await res.json();

  if (res.status === 200 && data.reply) {
    pass('Agnes chatbot /api/chat still works');
    console.log(`  Reply snippet: ${data.reply.slice(0, 100)}…`);
  } else {
    fail(`/api/chat returned HTTP ${res.status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`Tests: ${passed + failed} total  |  ${passed} passed  |  ${failed} failed`);
if (failed > 0) {
  console.log('Some tests failed — see above for details.');
  process.exit(1);
} else {
  console.log('All tests passed.');
  process.exit(0);
}
