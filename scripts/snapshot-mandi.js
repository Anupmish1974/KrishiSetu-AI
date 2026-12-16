// Fast, standalone snapshot of REAL mandi prices (data.gov.in / AGMARKNET).
// Run on a computer in India:  npm.cmd run snapshot   -> creates data/mandi-snapshot.json
const fs = require("fs"), path = require("path");
try { for (const line of fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8").split(/\r?\n/)) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch (_) {}
const KEY = (process.env.DATA_GOV_API_KEY || "").trim(), BASE = process.env.DATA_GOV_BASE || "https://api.data.gov.in";
const RES = "9ef84268-d588-465a-a308-a864a43d0070";
if (KEY.length < 12) { console.log("DATA_GOV_API_KEY .env mein nahi mili."); process.exit(1); }
const COMM = ["Wheat", "Soyabean", "Onion", "Potato", "Tomato", "Paddy(Dhan)(Common)", "Maize", "Mustard", "Cotton", "Gram Dal"];
const STATES = ["Madhya Pradesh", "Uttar Pradesh", "Rajasthan", "Maharashtra", "Gujarat", "Punjab", "Haryana", "Bihar", "Chhattisgarh", "Karnataka", "West Bengal"];
const FILE = path.join(__dirname, "..", "data", "mandi-snapshot.json");
let snap = {}; try { snap = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (_) {}
const key = (c, s) => [c, s, ""].map(x => x.toLowerCase()).join("|");
const num = v => { const n = parseFloat(String(v).replace(/,/g, "")); return Number.isFinite(n) ? n : null; };
const pd = s => { const m = String(s).match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0; };
const save = () => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(snap)); };
async function one(c, s) {
  for (const [fs_, fc] of [["state", "commodity"], ["State", "Commodity"]]) {
    const q = new URLSearchParams({ "api-key": KEY, format: "json", limit: "500" }); q.set(`filters[${fc}]`, c); q.set(`filters[${fs_}]`, s);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(`${BASE}/resource/${RES}?${q}`, { signal: ctl.signal }); const d = await r.json();
      if (!r.ok) return { err: `HTTP ${r.status} ${typeof d.error === "string" ? d.error : d.error?.message || d.message || ""}` };
      const recs = (d.records || []).map(x => ({ market: x.market || x.Market || "", district: x.district || x.District || "", state: x.state || x.State || "", variety: x.variety || x.Variety || "", grade: x.grade || x.Grade || "", arrival_date: x.arrival_date || x.Arrival_Date || "", min_price: num(x.min_price ?? x.Min_Price), max_price: num(x.max_price ?? x.Max_Price), modal_price: num(x.modal_price ?? x.Modal_Price) })).filter(x => x.market && x.modal_price);
      if (!recs.length) continue;
      const latest = Math.max(...recs.map(x => pd(x.arrival_date)));
      return { payload: { ok: true, demo: false, records: recs.filter(x => latest - pd(x.arrival_date) <= 2 * 864e5).slice(0, 200), latestDate: new Date(latest).toISOString().slice(0, 10), source: "Government of India - Open Government Data (AGMARKNET via data.gov.in)", fetchedAt: new Date().toISOString() } };
    } catch (e) { return { err: e.name === "AbortError" ? "timeout (12 sec)" : [e.message, e.cause && e.cause.code].filter(Boolean).join(" ") }; }
    finally { clearTimeout(t); }
  }
  return { empty: true };
}
process.on("SIGINT", () => { save(); console.log("\nCtrl+C: ab tak ka data save ho gaya."); process.exit(0); });
(async () => {
  let ok = 0, empty = 0, fail = 0, streak = 0, lastErr = "";
  for (const c of COMM) for (const s of STATES) {
    const r = await one(c, s);
    if (r.payload) { snap[key(c, s)] = r.payload; ok++; streak = 0; process.stdout.write("."); save(); }
    else if (r.empty) { empty++; process.stdout.write("-"); }
    else { fail++; streak++; lastErr = r.err; process.stdout.write("x"); if (streak >= 6) { console.log(`\nLagatar 6 baar fail: ${lastErr}\nRuk gaya. ${ok} khoj save hui.`); save(); process.exit(0); } }
    await new Promise(r => setTimeout(r, 300));
  }
  save(); console.log(`\nSaved ${ok} khoj (${empty} mein abhi data nahi, ${fail} fail${lastErr ? ": " + lastErr : ""}) -> data/mandi-snapshot.json`); process.exit(0);
})();
