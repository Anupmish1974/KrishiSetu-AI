"use strict";
// KrishiSetu AI - zero-dependency Node server (Node 18+).
// Secrets stay here on the server. The browser never sees an API key.
const http = require("http"), fs = require("fs"), path = require("path");

try { // tiny .env loader (no dotenv needed)
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch (_) {}

const PORT = process.env.PORT || 8080;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_FALLBACKS = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.5-flash").split(",").map(x => x.trim()).filter(Boolean);
const GEMINI_BASE = process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com";
const DG_BASE = process.env.DATA_GOV_BASE || "https://api.data.gov.in";
const DG_RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070"; // Current daily price of commodities (AGMARKNET)
const PUB = path.join(__dirname, "public");
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

const realKey = v => { const k = String(v || "").trim(); return k.length > 12 && !/PASTE|YOUR[_ -]|HERE$/i.test(k); };
const geminiKey = () => realKey(process.env.GEMINI_API_KEY) ? process.env.GEMINI_API_KEY.trim() : "";
const dataKey = () => realKey(process.env.DATA_GOV_API_KEY) ? process.env.DATA_GOV_API_KEY.trim() : "";

// ---- abuse protection: a public URL must not let strangers burn your API quota ----
const hits = new Map(); let dayKey = "", dayCount = 0;
const DAILY_AI_CAP = +process.env.DAILY_AI_CAP || 400;
function allow(ip, bucket, max, windowMs) {
  const k = bucket + "|" + ip, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < windowMs);
  if (a.length >= max) { hits.set(k, a); return false; }
  a.push(now); hits.set(k, a); return true;
}
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.some(t => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();
const clientIp = req => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "?";

function send(res, status, data, extra = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(JSON.stringify(data));
}
function readJson(req, max = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = "", size = 0;
    req.on("data", c => { size += c.length; if (size > max) { reject(Object.assign(new Error("Request too large"), { status: 413 })); req.destroy(); } else raw += c; });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); } });
    req.on("error", reject);
  });
}
const timeoutFetch = (url, opt = {}, ms = 40000) => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...opt, signal: c.signal }).finally(() => clearTimeout(t));
};

// ---- guardrail: never let dosage / pesticide quantity instructions reach a farmer ----
const UNSAFE = /(\d+(\.\d+)?\s*(ml|mL|मि\.?\s?ली|gm|grams?|ग्राम|kg|किलो|litres?|liters?|लीटर|l\b)\s*(\/|per|प्रति|in|में)?)|((per|प्रति)\s*(acre|hectare|bigha|एकड़|हेक्टेयर|बीघा))|(\bdose\b|\bdosage\b|मात्रा)/i;
function guard(list) {
  let removed = 0; const out = [];
  for (const s of Array.isArray(list) ? list : []) { const x = String(s || "").trim(); if (!x) continue; if (UNSAFE.test(x)) removed++; else out.push(x.slice(0, 400)); }
  return { out, removed };
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    crop_seen: { type: "STRING" },
    image_quality: { type: "STRING", enum: ["good", "fair", "poor", "no_image"] },
    severity: { type: "STRING", enum: ["low", "medium", "high", "unclear"] },
    summary: { type: "STRING" },
    observations: { type: "ARRAY", items: { type: "STRING" } },
    possible_causes: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, likelihood_percent: { type: "INTEGER" }, why: { type: "STRING" } }, required: ["name", "likelihood_percent", "why"] } },
    safe_steps: { type: "ARRAY", items: { type: "STRING" } },
    extra_info_needed: { type: "ARRAY", items: { type: "STRING" } },
    need_expert: { type: "BOOLEAN" }
  },
  required: ["summary", "observations", "possible_causes", "safe_steps", "severity", "need_expert"]
};

function demoAnalysis(lang) {
  const hi = lang !== "en";
  return {
    demo: true,
    crop_seen: hi ? "टमाटर (डेमो)" : "Tomato (demo)", image_quality: "good", severity: "medium",
    summary: hi ? "डेमो उदाहरण: पत्तियों पर भूरे गोल धब्बे दिख रहे हैं। यह नमी वाली फफूँद जैसा लक्षण हो सकता है, पर पक्का निदान नहीं है।" : "Demo example: round brown spots are visible on leaves. This may be a moisture-related fungal pattern, but it is not a confirmed diagnosis.",
    observations: hi ? ["निचली पत्तियों पर गोल भूरे धब्बे", "धब्बों के चारों ओर हल्का पीला घेरा", "पत्तियाँ घनी और आपस में सटी हैं"] : ["Round brown spots on lower leaves", "Light yellow halo around spots", "Leaves are dense and touching"],
    possible_causes: hi ? [{ name: "पत्ती धब्बा रोग (फफूँद)", likelihood_percent: 55, why: "गोल धब्बे और पीला घेरा" }, { name: "जीवाणु धब्बा", likelihood_percent: 25, why: "नमी में समान लक्षण" }, { name: "पोषक तत्व की कमी", likelihood_percent: 10, why: "पीलापन, पर धब्बे कम मेल खाते हैं" }] : [{ name: "Fungal leaf spot", likelihood_percent: 55, why: "Round spots with yellow halo" }, { name: "Bacterial spot", likelihood_percent: 25, why: "Similar look in humid weather" }, { name: "Nutrient deficiency", likelihood_percent: 10, why: "Yellowing, but spots fit less" }],
    safe_steps: hi ? ["संक्रमित निचली पत्तियाँ हटाकर खेत से बाहर नष्ट करें", "पौधों के बीच हवा आने दें, पत्तियों पर शाम को पानी न डालें", "रोज़ 2-3 पौधों की फोटो लेकर फैलाव देखें", "स्थानीय कृषि विज्ञान केंद्र (KVK) से पुष्टि कराएँ"] : ["Remove infected lower leaves and destroy them away from the field", "Improve air flow; avoid wetting leaves in the evening", "Photograph 2-3 plants daily to track spread", "Get it confirmed by the local Krishi Vigyan Kendra (KVK)"],
    extra_info_needed: hi ? ["पत्ती के नीचे की फोटो", "कितने % पौधों पर लक्षण हैं"] : ["Photo of the underside of the leaf", "What share of plants show symptoms"],
    need_expert: true, guardrail: { removed: 0 }, model: "demo"
  };
}

// Gemini 2.x and 3.x need slightly different settings: 3.x keeps default temperature and has its own thinking control.
function genConfig(model = GEMINI_MODEL) {
  const g3 = /gemini-3/.test(model);
  const c = { maxOutputTokens: g3 ? 4096 : 2048, responseMimeType: "application/json", responseSchema: SCHEMA };
  if (!g3) { c.temperature = 0.2; c.thinkingConfig = { thinkingBudget: 0 }; }
  return c;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Google sometimes answers "high demand" (503/429). Retry the main model, then try fallback models.
async function callGemini(parts) {
  const plan = [[GEMINI_MODEL, 3], ...GEMINI_FALLBACKS.filter(m => m !== GEMINI_MODEL).map(m => [m, 1])];
  let last = null;
  for (const [model, tries] of plan) {
    for (let i = 0; i < tries; i++) {
      try {
        const r = await timeoutFetch(`${GEMINI_BASE}/v1beta/models/${model}:generateContent`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey() },
          body: JSON.stringify({ contents: [{ parts }], generationConfig: genConfig(model) })
        }, 30000);
        const data = await r.json().catch(() => ({}));
        if (r.ok) return { ok: true, data, model };
        last = { ok: false, status: r.status, message: data.error?.message || String(r.status) };
        if (![429, 500, 502, 503, 504].includes(r.status)) break; // not temporary: try next model, no retry
        await sleep(1200 * (i + 1));
      } catch (e) { last = { ok: false, status: 0, message: e.name === "AbortError" ? "timeout" : e.message }; await sleep(800); }
    }
  }
  return last || { ok: false, status: 0, message: "no model available" };
}

async function analyze(req, res) {
  const ip = clientIp(req);
  const today = new Date().toISOString().slice(0, 10); if (today !== dayKey) { dayKey = today; dayCount = 0; }
  const body = await readJson(req);
  const lang = body.lang === "en" ? "en" : "hi";
  const crop = String(body.crop || "").slice(0, 80), symptoms = String(body.symptoms || "").slice(0, 1000);
  const hasImg = typeof body.image === "string" && body.image.length > 100;
  if (hasImg && !/^image\/(jpeg|png|webp)$/.test(body.mimeType || "")) return send(res, 400, { error: lang === "en" ? "Please choose a JPG, PNG or WEBP photo." : "कृपया JPG, PNG या WEBP फोटो चुनें।" });
  if (hasImg && body.image.length > 7 * 1024 * 1024) return send(res, 413, { error: lang === "en" ? "Photo is too large." : "फोटो बहुत बड़ी है।" });
  if (!hasImg && symptoms.trim().length < 5) return send(res, 400, { error: lang === "en" ? "Add a photo or describe the symptoms." : "फोटो जोड़ें या लक्षण लिखें।" });

  if (!geminiKey()) return send(res, 200, demoAnalysis(lang)); // clearly flagged demo, so the app still shows its flow
  if (!allow(ip, "ai", 8, 3600e3) || dayCount >= DAILY_AI_CAP)
    return send(res, 429, { error: lang === "en" ? "Too many AI requests right now. Please try again in a while." : "अभी AI जाँच के अनुरोध बहुत हो गए हैं। कुछ देर बाद फिर कोशिश करें।" });
  dayCount++;

  const prompt = `You are a cautious crop-health assistant for Indian smallholder farmers.
Look ONLY at what is visible in the image and the farmer's words. Reply in ${lang === "en" ? "simple English" : "simple, everyday Hindi (Devanagari)"}.
Rules: never claim a certain diagnosis; give 1-3 possible causes with honest likelihood percentages that add up to at most 100; if the photo is blurry or not a plant, say so and set severity "unclear" and image_quality "poor".
Safe steps must be NON-CHEMICAL (field hygiene, spacing, water management, isolating plants, monitoring, taking better photos).
NEVER name a pesticide/fungicide/chemical product and NEVER give any quantity, dose, dilution or per-acre amount.
Set need_expert true whenever severity is medium/high or unclear. Keep each line under 25 words.
Crop chosen by farmer: ${crop || "not given"}. Farmer's description: ${symptoms || "not given"}.`;
  const parts = [{ text: prompt }];
  if (hasImg) parts.push({ inlineData: { mimeType: body.mimeType, data: body.image } });
  try {
    const g = await callGemini(parts);
    if (!g.ok) return send(res, 502, { error: g.status === 503 || g.status === 429 || g.status === 0 ? (lang === "en" ? "The AI service is very busy right now. Please try again in a minute." : "AI सेवा पर अभी बहुत भीड़ है। एक मिनट बाद फिर कोशिश करें।") : (lang === "en" ? "AI service error: " : "AI सेवा में दिक्कत: ") + g.message });
    const data = g.data, usedModel = g.model;
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
    let j; try { j = JSON.parse(text); } catch { return send(res, 502, { error: lang === "en" ? "AI returned an unreadable answer. Try again." : "AI का जवाब पढ़ा नहीं जा सका। फिर कोशिश करें।" }); }
    const steps = guard(j.safe_steps), extra = guard(j.extra_info_needed), obs = guard(j.observations);
    const causes = (Array.isArray(j.possible_causes) ? j.possible_causes : []).slice(0, 3).map(c => ({ name: String(c.name || "").slice(0, 120), why: String(c.why || "").slice(0, 200), likelihood_percent: Math.max(0, Math.min(100, Math.round(+c.likelihood_percent || 0))) }));
    const sev = ["low", "medium", "high", "unclear"].includes(j.severity) ? j.severity : "unclear";
    return send(res, 200, {
      demo: false, crop_seen: String(j.crop_seen || "").slice(0, 80), image_quality: j.image_quality || (hasImg ? "fair" : "no_image"), severity: sev,
      summary: String(j.summary || "").slice(0, 600), observations: obs.out, possible_causes: causes, safe_steps: steps.out, extra_info_needed: extra.out,
      need_expert: sev !== "low" || !!j.need_expert, guardrail: { removed: steps.removed + extra.removed + obs.removed }, model: usedModel
    });
  } catch (e) { return send(res, 502, { error: (lang === "en" ? "Could not reach the AI service: " : "AI सेवा तक पहुँच नहीं हो सकी: ") + (e.name === "AbortError" ? "timeout" : e.message) }); }
}

// ---- Mandi prices: Government of India open data (AGMARKNET via data.gov.in) ----
const parseDate = s => { const m = String(s).match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0; };
const num = v => { const n = parseFloat(String(v).replace(/,/g, "")); return Number.isFinite(n) ? n : null; };

// Last good real answer per search is remembered (memory + best-effort file), so an empty "today" feed
// still shows the most recent REAL government data, clearly labelled with its date. Never invented.
const CACHE_FILE = path.join(__dirname, "cache-mandi.json"); let cache = {};
try { cache = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "mandi-snapshot.json"), "utf8")); } catch (_) {} // real data captured earlier (npm run snapshot)
try { cache = { ...cache, ...JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) }; } catch (_) {}
const cacheKey = (c, s_, d) => [c, s_, d].map(x => String(x || "").toLowerCase()).join("|");
function saveCache(k, v) { cache[k] = v; try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch (_) {} }

function demoMandi(commodity, state) {
  let h = 0; for (const c of commodity + state) h = (h * 31 + c.charCodeAt(0)) % 1000;
  const base = 1800 + (h % 40) * 90, mk = ["Karond", "Indore", "Ujjain", "Sehore", "Dewas", "Vidisha", "Hoshangabad", "Itarsi"];
  const d = new Date(); const dd = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  return mk.map((m, i) => { const modal = base + ((h * (i + 3)) % 380) - 120; return { market: m, district: m, state: state || "Madhya Pradesh", variety: "Sample", grade: "FAQ", arrival_date: dd, min_price: modal - 140, max_price: modal + 160, modal_price: modal }; });
}

async function mandiLive(commodity, state, district) {
  // data.gov.in field-name casing differs between resources, and a state filter can come back empty,
  // so try several query shapes, and fall back to commodity-only + filtering here on the server.
  const attempts = [
    { names: ["state", "district", "commodity"], useState: true },
    { names: ["State", "District", "Commodity"], useState: true },
    { names: ["state", "district", "commodity"], useState: false },
    { names: ["State", "District", "Commodity"], useState: false }
  ];
  let rows = [], lastErr = null; const tried = [];
  const eq = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  for (const at of attempts) {
    const [fs_, fd, fc] = at.names;
    const q = new URLSearchParams({ "api-key": dataKey(), format: "json", limit: at.useState ? "500" : "1000" });
    q.set(`filters[${fc}]`, commodity);
    if (at.useState) { if (state) q.set(`filters[${fs_}]`, state); if (district) q.set(`filters[${fd}]`, district); }
    try {
      const r = await timeoutFetch(`${DG_BASE}/resource/${DG_RESOURCE}?${q}`, { headers: { Accept: "application/json" } }, 25000);
      const d = await r.json();
      if (!r.ok || d.error) { lastErr = { status: r.status, msg: typeof d.error === "string" ? d.error : d.error?.message || d.message || "" }; tried.push({ shape: at.names[2] + (at.useState ? "+state" : " only"), status: r.status }); if ([401, 403, 429].includes(r.status)) break; continue; }
      lastErr = null; let got = d.records || [];
      tried.push({ shape: at.names[2] + (at.useState ? "+state" : " only"), status: r.status, rows: got.length, total: d.total });
      if (!at.useState) got = got.filter(x => (!state || eq(x.state || x.State, state)) && (!district || eq(x.district || x.District, district)));
      if (got.length) { rows = got; break; }
    } catch (e) { lastErr = { status: 0, msg: e.name === "AbortError" ? "timeout" : [e.message, e.cause?.code].filter(Boolean).join(" ") }; tried.push({ shape: at.names[2], error: lastErr.msg }); }
  }
  if (lastErr && !rows.length) {
    const hit0 = cache[cacheKey(commodity, state, district)] || cache[cacheKey(commodity, state, "")];
    if (hit0 && (lastErr.status === 0 || lastErr.status >= 500)) return [200, { ...hit0, cached: true, debug: tried }]; // server cannot reach data.gov.in: show last real data
    const hint = lastErr.status === 401 || lastErr.status === 403 ? "API key अमान्य या निष्क्रिय है।" : lastErr.status === 429 ? "सरकारी API की limit पूरी हो गई।" : "सरकारी डेटा सेवा अभी जवाब नहीं दे रही।";
    return [502, { error: `${hint} (HTTP ${lastErr.status}) ${lastErr.msg}`.trim() }];
  }
  if (!rows.length) { // is the whole feed empty right now, or just this search?
    try {
      const r = await timeoutFetch(`${DG_BASE}/resource/${DG_RESOURCE}?${new URLSearchParams({ "api-key": dataKey(), format: "json", limit: "1" })}`, { headers: { Accept: "application/json" } }, 15000);
      const d = await r.json(); tried.push({ shape: "NO FILTER (whole feed)", status: r.status, total: d.total, updated: d.updated_date || d.updated });
    } catch (e) { tried.push({ shape: "NO FILTER", error: e.message }); }
    const hit = cache[cacheKey(commodity, state, district)] || cache[cacheKey(commodity, state, "")];
    if (hit) return [200, { ...hit, cached: true, debug: tried }];
  }
  const recs = rows.map(r => ({
    market: r.market || r.Market || "", district: r.district || r.District || "", state: r.state || r.State || "", variety: r.variety || r.Variety || "", grade: r.grade || r.Grade || "",
    arrival_date: r.arrival_date || r.Arrival_Date || "", min_price: num(r.min_price ?? r.Min_Price), max_price: num(r.max_price ?? r.Max_Price), modal_price: num(r.modal_price ?? r.Modal_Price)
  })).filter(r => r.market && r.modal_price);
  const latest = Math.max(0, ...recs.map(r => parseDate(r.arrival_date)));
  const fresh = recs.filter(r => latest - parseDate(r.arrival_date) <= 2 * 864e5); // latest date (+ up to 2 days earlier)
  const payload = { ok: true, demo: false, records: fresh.slice(0, 200), latestDate: latest ? new Date(latest).toISOString().slice(0, 10) : null, source: "Government of India - Open Government Data (AGMARKNET via data.gov.in)", debug: tried, fetchedAt: new Date().toISOString() };
  if (payload.records.length) saveCache(cacheKey(commodity, state, district), payload);
  return [200, payload];
}

async function mandi(req, res, url) {
  const ip = clientIp(req);
  const commodity = (url.searchParams.get("commodity") || "").trim().slice(0, 60);
  const state = (url.searchParams.get("state") || "").trim().slice(0, 60);
  const district = (url.searchParams.get("district") || "").trim().slice(0, 60);
  if (!commodity) return send(res, 400, { error: "commodity required" });
  if (!allow(ip, "mandi", 40, 3600e3)) return send(res, 429, { error: "Too many requests. Try again later." });
  if (!dataKey()) return send(res, 200, { ok: true, demo: true, records: demoMandi(commodity, state), source: "DEMO SAMPLE - not real prices (no data.gov.in key configured)", fetchedAt: new Date().toISOString() });
  const [status, payload] = await mandiLive(commodity, state, district);
  return send(res, status, payload);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const sec = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
  try {
    if (url.pathname === "/api/status") return send(res, 200, { ok: true, ai: { configured: !!geminiKey(), model: GEMINI_MODEL }, mandi: { configured: !!dataKey() }, weather: "Open-Meteo", time: new Date().toISOString() });
    if (url.pathname === "/healthz") return send(res, 200, { ok: true });
    if (url.pathname === "/api/analyze" && req.method === "POST") return await analyze(req, res);
    if (url.pathname === "/api/mandi" && req.method === "GET") return await mandi(req, res, url);
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "Not found" });
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const fp = path.normalize(path.join(PUB, rel));
    if (!fp.startsWith(PUB + path.sep) && fp !== PUB) { res.writeHead(403); return res.end("Forbidden"); }
    fs.readFile(fp, (err, data) => {
      if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Not found"); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream", "Cache-Control": "public, max-age=300", ...sec }); res.end(data);
    });
  } catch (e) { send(res, e.status || 500, { error: e.message || "Server error" }); }
});
if (require.main === module) server.listen(PORT, () => console.log(`KrishiSetu AI running on http://localhost:${PORT}  | AI: ${geminiKey() ? "ON" : "demo"} | Mandi: ${dataKey() ? "ON" : "demo"}`));
module.exports = server; module.exports.mandiLive = mandiLive; module.exports.cacheKey = cacheKey;
