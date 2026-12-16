// Offline smoke test: mocks Gemini + data.gov.in, then checks every route and the safety filter.
const http = require("http"), assert = require("assert");
let n503 = 0;
const mock = http.createServer((req, res) => {
  let b = ""; req.on("data", c => b += c); req.on("end", () => {
    res.setHeader("Content-Type", "application/json");
    if (req.url.includes(":generateContent") && b.includes("RETRYTEST") && n503++ < 1) { res.statusCode = 503; return res.end(JSON.stringify({ error: { message: "high demand" } })); }
    if (req.url.includes(":generateContent")) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ crop_seen: "Tomato", image_quality: "good", severity: "medium", summary: "Spots seen", observations: ["Brown spots"], possible_causes: [{ name: "Leaf spot", likelihood_percent: 60, why: "round spots" }], safe_steps: ["Remove infected leaves", "Spray 2 ml per litre fungicide"], extra_info_needed: ["Photo of underside"], need_expert: true }) }] } }] }));
    if (req.url.includes("/resource/")) return res.end(JSON.stringify({ records: [{ state: "Madhya Pradesh", district: "Bhopal", market: "Karond", commodity: "Wheat", variety: "Sharbati", arrival_date: "14/12/2026", min_price: "2500", max_price: "3100", modal_price: "2800" }, { state: "Madhya Pradesh", district: "Indore", market: "Indore", commodity: "Wheat", variety: "Lokwan", arrival_date: "14/12/2026", min_price: "2400", max_price: "3000", modal_price: "2700" }, { state: "x", district: "y", market: "Old", commodity: "Wheat", arrival_date: "01/11/2026", modal_price: "9" }] }));
    res.statusCode = 404; res.end("{}");
  });
});
mock.listen(0, async () => {
  const mp = mock.address().port; process.env.GEMINI_BASE = process.env.DATA_GOV_BASE = "http://127.0.0.1:" + mp;
  process.env.GEMINI_API_KEY = "test-gemini-key-123456"; process.env.DATA_GOV_API_KEY = "test-datagov-key-123456";
  const app = require("../server.js"); app.listen(0, async () => {
    const base = "http://127.0.0.1:" + app.address().port, j = async (p, o) => { const r = await fetch(base + p, o); return [r.status, await r.json().catch(() => ({}))]; };
    let [s, d] = await j("/api/status"); assert(s === 200 && d.ai.configured && d.mandi.configured, "status");
    [s, d] = await j("/api/analyze", { method: "POST", body: JSON.stringify({ crop: "Tomato", symptoms: "spots on leaves", lang: "en" }) });
    assert(s === 200 && !d.demo && d.guardrail.removed === 1 && d.safe_steps.length === 1, "analyze + guardrail removes dose line");
    [s, d] = await j("/api/analyze", { method: "POST", body: JSON.stringify({ symptoms: "RETRYTEST spots", lang: "en" }) }); assert(s === 200 && d.safe_steps, "retries after a 503 high-demand answer");
    [s, d] = await j("/api/analyze", { method: "POST", body: JSON.stringify({ lang: "en" }) }); assert(s === 400, "needs input");
    [s, d] = await j("/api/mandi?commodity=Wheat&state=Madhya%20Pradesh"); assert(s === 200 && d.records.length === 2 && !d.demo, "mandi keeps latest date only");
    [s, d] = await j("/api/mandi"); assert(s === 400, "mandi needs commodity");
    let r = await fetch(base + "/sw.js"); assert(r.status === 200, "sw.js"); r = await fetch(base + "/"); assert(r.status === 200 && (await r.text()).includes("KrishiSetu"), "index");
    r = await fetch(base + "/..%2fserver.js"); assert(r.status !== 200, "no path traversal");
    for (let i = 0; i < 8; i++) await j("/api/analyze", { method: "POST", body: JSON.stringify({ symptoms: "spots on leaves", lang: "en" }) });
    [s] = await j("/api/analyze", { method: "POST", body: JSON.stringify({ symptoms: "spots on leaves", lang: "en" }) }); assert(s === 429, "rate limit");
    console.log("ALL TESTS PASSED"); process.exit(0);
  });
});
