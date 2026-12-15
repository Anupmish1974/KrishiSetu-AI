# KrishiSetu AI 🌾 — Adaptics Open Innovation Hackathon, Round 2

**AI-assisted farm advisory + verified mandi price companion for smallholder farmers** (Hindi / English).

| Module | What it does | Data source |
|---|---|---|
| 🌱 Crop Doctor | Photo + symptoms → possible causes with honest likelihood %, safe non-chemical steps, expert escalation, read-aloud | Gemini (vision) |
| ⛅ Weather & farm actions | 7-day forecast turned into plain actions: spray window, irrigation, heat/frost, fungal-risk | Open-Meteo |
| 📊 Mandi prices | Compare modal prices across markets, highest/lowest gap, latest date only | data.gov.in (AGMARKNET) |

| 🎙️ Voice assistant | Ask "गेहूं का भाव क्या है?" / "भोपाल का मौसम"; answers are spoken back (Hindi/English) | Web Speech API + the modules above |
| 🧮 Fertiliser calculator | Turns Soil Health Card N-P-K (kg/ha) + area into urea / DAP / MOP quantities (arithmetic only) | Standard nutrient contents |
| 🏛️ Govt schemes | PM-KISAN, PMFBY, Soil Health Card, KCC/myScheme, e-NAM with official links + helplines | Official portals |
| 📴 Offline mode | Service worker: schemes, helplines and calculator open without internet | - |

## Why it is different
- **Hybrid, not a chatbot:** AI only interprets the farmer's photo/words; every weather and price number comes from a named, dated source.
- **Safety guardrail on the server:** a filter removes any pesticide/dose/quantity instruction before it reaches the farmer (see `guard()` in `server.js`, covered by `npm test`).
- **Abuse protection:** per-IP and daily limits so a public URL cannot drain the API quota.
- **Low-bandwidth by design:** photos are compressed in the browser before upload (typically 90%+ smaller), zero front-end dependencies, voice input and read-aloud.
- **Demo mode:** without API keys the app still shows its full flow with clearly labelled demo data (never presented as real).

## Run locally
```bash
node -v            # 18 or newer
cp .env.example .env   # then paste your keys inside .env
npm start          # http://localhost:8080
npm test           # offline smoke test (mocks Gemini + data.gov.in)
```
Keys (both free): `GEMINI_API_KEY` (aistudio.google.com/apikey), `DATA_GOV_API_KEY` (data.gov.in → My Account → API key). Keys live only on the server (`.env`), never in browser code or Git.

## Architecture
`browser (vanilla JS, PWA-ready)` → `server.js (zero-dependency Node)` → Gemini / data.gov.in. Weather is called directly from the browser (public API, no key).

## Phase 2 roadmap
Direct marketplace, cold-storage booking, transport pooling, equipment rental, agri-credit score, QR traceability, satellite NDVI, stubble/husk resale: to be piloted with real farmers and partners.

## Limitations (honest)
Not a diagnosis tool. Mandi data is reported wholesale price, not a farm-gate offer. Some mandis do not report daily. Prototype, not a government service.

Built by Aashi Mishra.
