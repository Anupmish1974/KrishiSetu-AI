"use strict";
const $ = id => document.getElementById(id), qa = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let lang = (() => { try { return localStorage.getItem("ks_lang") || "hi"; } catch { return "hi"; } })();
const L = (hi, en) => lang === "hi" ? hi : en;

/* ---------- i18n: Hindi text lives in the HTML, English here ---------- */
const EN = {
  tag: "Your smart farming companion", eyebrow: "AI help · verified data · farmer first", h1: "Every farm question,<br><em>one place to answer.</em>",
  lead: "Check your crop from a photo, plan farm work by weather, and compare government mandi prices, in simple language.",
  cta1: "🌱 Check my crop", cta2: "📊 See mandi prices", chk: "Checking service status…",
  t1: "Crop Doctor", t1s: "Photo + symptoms", t2: "Weather & farm actions", t2s: "7-day forecast", t3: "Mandi prices", t3s: "Government records",
  c_h: "Tell us about your crop", c_crop: "Crop", c_sym: "Symptoms (optional if you add a photo)", c_ph: "e.g. yellow spots on leaves, dry edges...", c_photo: "A clear photo of the crop",
  c_drop: "Choose or drop a photo", c_dropS: "The photo is auto-compressed, so it works on weak internet", c_go: "✨ Check with AI", c_priv: "🔒 The photo is sent to AI only when you press the button and is never stored.",
  r_e1: "Your report will appear here", r_e2: "Add a photo or symptoms and press “Check with AI”.",
  w_t: "⚠️ Safety limit", w_b: 'This is not a confirmed diagnosis. Do not decide any pesticide or dose without expert advice. In serious cases call Kisan Call Centre <a href="tel:18001801551">1800-180-1551</a>.',
  w_h: "Weather near your farm", w_ph: "Village / city", w_go: "Show weather", w_loc: "📍 My location", w_e: "Enter a place to see weather and farm advice.",
  m_h: "Compare government mandi prices", m_c: "Crop", m_s: "State", m_d: "District (optional)", m_go: "Find prices", m_e: "Pick a crop and state, then find prices.",
  p1h: "Never a final diagnosis", p1: "AI only suggests possible causes with honest uncertainty, and sends you to an expert when needed.",
  p2h: "Every number has a source", p2: "Weather from Open-Meteo, mandi prices from data.gov.in (AGMARKNET), with dates. No price is ever made up.",
  p3h: "Dose & medicine blocked", p3: "A server-side safety filter removes pesticide quantity style instructions.",
  p4h: "Built for low data", p4: "Photos are shrunk before upload; light page, voice input and read-aloud.",
  foot: "Prototype. Not a government service or a substitute for an agriculture expert. By Aashi Mishra"
};
function applyLang() {
  document.documentElement.lang = lang;
  qa("[data-i18n]").forEach(e => { if (!e.dataset.hi) e.dataset.hi = e.innerHTML; const k = e.dataset.i18n; e.innerHTML = lang === "hi" || !EN[k] ? e.dataset.hi : EN[k]; });
  qa("[data-i18n-ph]").forEach(e => { if (!e.dataset.hi) e.dataset.hi = e.placeholder; const k = e.dataset.i18nPh; e.placeholder = lang === "hi" || !EN[k] ? e.dataset.hi : EN[k]; });
  $("lhi").classList.toggle("on", lang === "hi"); $("len").classList.toggle("on", lang === "en");
  qa("#cropName option").forEach(o => { const [en, hi] = o.value.split("|"); o.textContent = lang === "hi" ? hi : en; });
  fillMandiOptions(); renderStatus();
  if (typeof renderSchemes === 'function') { renderSchemes(); renderFert(); } if (lastAnalysis) renderAnalysis(lastAnalysis); if (lastWeather) renderWeather(lastWeather); if (lastMandi) renderMandi(lastMandi);
}
function setLang(l) { lang = l; try { localStorage.setItem("ks_lang", l); } catch {} applyLang(); }
$("lhi").onclick = () => setLang("hi"); $("len").onclick = () => setLang("en");

/* ---------- tabs ---------- */
function openTab(n) { qa(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === n)); qa(".panel").forEach(p => p.classList.toggle("on", p.id === n)); }
qa(".tab").forEach(t => t.onclick = () => openTab(t.dataset.tab));
qa("[data-go]").forEach(b => b.onclick = () => { openTab(b.dataset.go); $("crop").scrollIntoView({ behavior: "smooth", block: "start" }); });

/* ---------- service status ---------- */
let status = null;
function renderStatus() {
  const el = $("status"); if (!status) return;
  el.classList.add("ok");
  el.lastElementChild.textContent = L(`फोटो AI: ${status.ai.configured ? "चालू" : "डेमो मोड"} · सरकारी मंडी: ${status.mandi.configured ? "चालू" : "डेमो मोड"} · मौसम: Open-Meteo`,
    `Photo AI: ${status.ai.configured ? "live" : "demo mode"} · Govt mandi: ${status.mandi.configured ? "live" : "demo mode"} · Weather: Open-Meteo`);
}
fetch("/api/status").then(r => r.json()).then(s => { status = s; renderStatus(); }).catch(() => { $("status").lastElementChild.textContent = L("सर्वर से संपर्क नहीं हो पा रहा", "Cannot reach server"); });

/* ---------- voice input ---------- */
$("mic").onclick = () => {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return alert(L("इस ब्राउज़र में आवाज़ से लिखना उपलब्ध नहीं। Chrome आज़माएँ।", "Voice input is not supported here. Try Chrome."));
  const r = new R(); r.lang = lang === "hi" ? "hi-IN" : "en-IN"; $("mic").classList.add("rec");
  r.onresult = e => { $("symptoms").value = ($("symptoms").value + " " + e.results[0][0].transcript).trim(); };
  r.onend = r.onerror = () => $("mic").classList.remove("rec"); r.start();
};

/* ---------- photo: pick, compress ---------- */
let photo = null; // {b64, mime}
const drop = $("drop");
drop.onclick = () => $("photo").click();
["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => { if (e.dataTransfer.files[0]) takePhoto(e.dataTransfer.files[0]); });
$("photo").onchange = e => { if (e.target.files[0]) takePhoto(e.target.files[0]); };
function compress(file, max = 1280, q = 0.82) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", q); URL.revokeObjectURL(url); res({ dataUrl: data, b64: data.split(",")[1], mime: "image/jpeg" });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bad image")); }; img.src = url;
  });
}
async function takePhoto(file) {
  if (!/^image\//.test(file.type)) return alert(L("कृपया फोटो चुनें।", "Please choose a photo."));
  try {
    const c = await compress(file); photo = c;
    $("dropMsg").classList.add("hide"); $("pvWrap").classList.remove("hide"); $("pv").src = c.dataUrl;
    const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.round(n / 1024) + " KB";
    $("pvInfo").textContent = L(`डेटा बचत: ${kb(file.size)} → ${kb(c.b64.length * 0.75)} (दोबारा चुनने के लिए दबाएँ)`, `Data saved: ${kb(file.size)} → ${kb(c.b64.length * 0.75)} (tap to change)`);
  } catch { alert(L("यह फोटो खुल नहीं सकी। JPG या PNG चुनें।", "Could not open this photo. Choose JPG or PNG.")); }
}

/* ---------- crop analysis ---------- */
let lastAnalysis = null;
const SEV = { low: ["b-low", "🟢", "कम चिंता", "Low concern"], medium: ["b-medium", "🟡", "ध्यान दें", "Needs attention"], high: ["b-high", "🔴", "जल्दी ध्यान दें", "Urgent attention"], unclear: ["b-unclear", "⚪", "स्पष्ट नहीं", "Unclear"] };
$("go").onclick = async () => {
  const [cropEn] = $("cropName").value.split("|"), symptoms = $("symptoms").value.trim();
  if (!photo && symptoms.length < 5) return alert(L("पहले फोटो जोड़ें या लक्षण लिखें/बोलें।", "Add a photo or describe the symptoms first."));
  const btn = $("go"); btn.disabled = true; btn.textContent = L("AI जाँच कर रहा है…", "AI is checking…");
  $("resEmpty").classList.add("hide"); $("resBody").classList.remove("hide"); $("resBody").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const r = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ crop: cropEn, symptoms, lang, image: photo?.b64, mimeType: photo?.mime }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || "error");
    lastAnalysis = d; renderAnalysis(d);
  } catch (e) { $("resBody").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  finally { btn.disabled = false; btn.textContent = L("✨ AI से जाँच करवाएँ", "✨ Check with AI"); }
};
function renderAnalysis(d) {
  const s = SEV[d.severity] || SEV.unclear, li = a => (a || []).map(x => `<li>${esc(x)}</li>`).join("");
  const causes = (d.possible_causes || []).map(c => `<div class="cause"><div class="l"><span>${esc(c.name)}</span><span>${c.likelihood_percent}%</span></div><div class="bar"><i style="width:${c.likelihood_percent}%"></i></div><small>${esc(c.why)}</small></div>`).join("");
  $("resBody").innerHTML = `
    <div class="res-h">${d.demo ? `<span class="badge b-demo">${L("डेमो उदाहरण (API key नहीं)", "Demo example (no API key)")}</span>` : ""}<span class="badge ${s[0]}">${s[1]} ${L(s[2], s[3])}</span>${d.crop_seen ? `<span class="badge b-unclear">🌾 ${esc(d.crop_seen)}</span>` : ""}</div>
    <p class="sum">${esc(d.summary)}</p>
    ${d.observations?.length ? `<div class="sec">${L("फोटो/विवरण में क्या दिखा", "What was seen")}</div><ul class="pl">${li(d.observations)}</ul>` : ""}
    ${causes ? `<div class="sec">${L("संभावित कारण (AI का अनुमान, पक्का नहीं)", "Possible causes (AI estimate, not certain)")}</div>${causes}` : ""}
    ${d.safe_steps?.length ? `<div class="sec">${L("अभी क्या करें (सुरक्षित, बिना रसायन)", "What to do now (safe, non-chemical)")}</div><ul class="ck">${li(d.safe_steps)}</ul>` : ""}
    ${d.extra_info_needed?.length ? `<div class="sec">${L("बेहतर जाँच के लिए चाहिए", "Needed for a better check")}</div><ul class="pl">${li(d.extra_info_needed)}</ul>` : ""}
    <div class="shield">🛡️ ${d.guardrail?.removed ? L(`सुरक्षा फ़िल्टर ने ${d.guardrail.removed} दवा/मात्रा वाली पंक्ति हटाई।`, `Safety filter removed ${d.guardrail.removed} dose/medicine line(s).`) : L("सुरक्षा जाँच पास: कोई दवा या मात्रा का निर्देश नहीं।", "Safety check passed: no medicine or dose instructions.")}</div>
    <div class="actions">${d.need_expert ? `<a class="btn primary" href="tel:18001801551">📞 ${L("विशेषज्ञ से बात करें (Kisan Call Centre)", "Talk to an expert (Kisan Call Centre)")}</a>` : ""}<button class="btn ghost-d" id="speak">🔊 ${L("सुनें", "Read aloud")}</button></div>`;
  $("speak").onclick = () => {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance([d.summary, ...(d.safe_steps || [])].join(". ")); u.lang = lang === "hi" ? "hi-IN" : "en-IN"; speechSynthesis.speak(u);
  };
}

/* ---------- weather ---------- */
let lastWeather = null;
const WX = c => c === 0 ? ["☀️", "साफ़", "Clear"] : c <= 2 ? ["🌤️", "थोड़े बादल", "Partly cloudy"] : c === 3 ? ["☁️", "बादल", "Overcast"] : c <= 48 ? ["🌫️", "कोहरा", "Fog"] : c <= 67 || (c >= 80 && c <= 82) ? ["🌧️", "बारिश", "Rain"] : c <= 77 ? ["❄️", "ठंड/बर्फ", "Cold"] : c >= 95 ? ["⛈️", "आँधी-तूफ़ान", "Thunderstorm"] : ["🌦️", "बौछारें", "Showers"];
async function loadWeather(lat, lon, name) {
  $("wOut").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=7`;
    const d = await (await fetch(u)).json(); if (!d.daily) throw new Error("no data");
    lastWeather = { d, name, at: new Date() }; renderWeather(lastWeather);
  } catch { $("wOut").innerHTML = `<div class="err">${L("मौसम की जानकारी नहीं मिली। इंटरनेट जाँचें।", "Could not load weather. Check your internet.")}</div>`; }
}
function farmActions(d) {
  const x = d.daily, c = d.current, out = [], rain3 = (x.precipitation_sum[0] || 0) + (x.precipitation_sum[1] || 0) + (x.precipitation_sum[2] || 0);
  const wind = x.wind_speed_10m_max[0], pop = x.precipitation_probability_max[0] ?? 0, tmax = x.temperature_2m_max[0], tmin = Math.min(...x.temperature_2m_min.slice(0, 3));
  if (wind <= 15 && pop <= 30 && (x.precipitation_sum[0] || 0) < 1) out.push(["good", "🌿", L("आज छिड़काव का अच्छा समय", "Good day for spraying"), L(`हवा ${wind} km/h, बारिश की संभावना ${pop}%। छिड़काव का फैसला विशेषज्ञ की सलाह से लें।`, `Wind ${wind} km/h, rain chance ${pop}%. Confirm any spray decision with an expert.`)]);
  else out.push(["warn2", "🌬️", L("आज छिड़काव टालें", "Avoid spraying today"), L(`हवा ${wind} km/h या बारिश की संभावना ${pop}%: दवा बह या उड़ सकती है।`, `Wind ${wind} km/h or ${pop}% rain chance: product may drift or wash off.`)]);
  if (rain3 < 2 && tmax >= 32) out.push(["warn2", "💧", L("सिंचाई पर ध्यान दें", "Plan irrigation"), L(`अगले 3 दिन सिर्फ़ ${rain3.toFixed(1)} mm बारिश, अधिकतम ${tmax}°C। मिट्टी की नमी जाँचें।`, `Only ${rain3.toFixed(1)} mm rain in 3 days, max ${tmax}°C. Check soil moisture.`)]);
  else if (rain3 >= 25) out.push(["bad", "🌊", L("पानी निकासी की तैयारी", "Prepare drainage"), L(`3 दिन में ${rain3.toFixed(0)} mm बारिश का अनुमान: खेत में पानी रुकने न दें, कटी फसल ढकें।`, `${rain3.toFixed(0)} mm rain expected in 3 days: avoid waterlogging, cover harvested produce.`)]);
  else out.push(["good", "💧", L("सिंचाई सामान्य रखें", "Routine irrigation"), L(`3 दिन में ${rain3.toFixed(1)} mm बारिश का अनुमान।`, `${rain3.toFixed(1)} mm rain expected in 3 days.`)]);
  if (tmax >= 40) out.push(["bad", "🔥", L("लू/गर्मी का तनाव", "Heat stress risk"), L(`अधिकतम ${tmax}°C: दोपहर में काम व सिंचाई से बचें, सुबह-शाम करें।`, `Max ${tmax}°C: avoid midday work/irrigation; do it early or late.`)]);
  if (tmin <= 4) out.push(["bad", "🥶", L("पाले का खतरा", "Frost risk"), L(`न्यूनतम ${tmin}°C: शाम को हल्की सिंचाई व ढकने से मदद मिल सकती है।`, `Min ${tmin}°C: light evening irrigation and covers may help.`)]);
  if (c.relative_humidity_2m >= 85 && c.temperature_2m >= 18 && c.temperature_2m <= 30) out.push(["warn2", "🍄", L("फफूँद रोग का जोखिम", "Fungal disease risk"), L(`नमी ${c.relative_humidity_2m}% और ${c.temperature_2m}°C: पत्तियों पर धब्बे रोज़ जाँचें।`, `Humidity ${c.relative_humidity_2m}% at ${c.temperature_2m}°C: inspect leaves daily for spots.`)]);
  return out;
}
function renderWeather(w) {
  const { d, name, at } = w, c = d.current, x = d.daily, wc = WX(c.weather_code);
  const dn = i => new Date(x.time[i]).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "short" });
  $("wOut").className = ""; $("wOut").innerHTML = `
    <div class="now"><span class="e">${wc[0]}</span><span class="t">${Math.round(c.temperature_2m)}°</span><div><b>${esc(name)}</b><small>${L(wc[1], wc[2])} · ${L("नमी", "Humidity")} ${c.relative_humidity_2m}% · ${L("हवा", "Wind")} ${c.wind_speed_10m} km/h</small></div></div>
    <div class="days">${x.time.map((_, i) => { const e = WX(x.weather_code[i]); return `<div class="day"><b>${dn(i)}</b><span class="e">${e[0]}</span><div>${Math.round(x.temperature_2m_max[i])}° / ${Math.round(x.temperature_2m_min[i])}°</div><div class="rain">💧 ${(x.precipitation_sum[i] || 0).toFixed(1)} mm</div></div>`; }).join("")}</div>
    <div class="sec">${L("आपके खेत के लिए आज की सलाह", "Today's advice for your farm")}</div>
    <div class="acts">${farmActions(d).map(a => `<div class="act ${a[0]}"><b>${a[1]} ${esc(a[2])}</b><small>${esc(a[3])}</small></div>`).join("")}</div>
    <p class="fine">${L("स्रोत: Open-Meteo · अपडेट", "Source: Open-Meteo · updated")} ${at.toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", { hour: "2-digit", minute: "2-digit" })}. ${L("यह पूर्वानुमान है; खेत की स्थानीय स्थिति अलग हो सकती है।", "This is a forecast; conditions at your field may differ.")}</p>`;
}
async function geocodeAndLoad() {
  const p = $("place").value.trim(); if (!p) return;
  try {
    const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(p)}&count=1&language=en&format=json`)).json();
    if (!g.results?.length) return ($("wOut").innerHTML = `<div class="err">${L("यह स्थान नहीं मिला। दूसरा नाम आज़माएँ।", "Place not found. Try another name.")}</div>`);
    const r = g.results[0]; loadWeather(r.latitude, r.longitude, [r.name, r.admin1].filter(Boolean).join(", "));
  } catch { $("wOut").innerHTML = `<div class="err">${L("इंटरनेट की दिक्कत।", "Network problem.")}</div>`; }
}
$("wGo").onclick = geocodeAndLoad; $("place").onkeydown = e => { if (e.key === "Enter") geocodeAndLoad(); };
$("wLoc").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => loadWeather(p.coords.latitude, p.coords.longitude, L("आपकी लोकेशन", "Your location")), () => alert(L("लोकेशन की अनुमति नहीं मिली। गाँव/शहर का नाम लिखें।", "Location permission denied. Type a place instead.")), { timeout: 10000 }) : alert(L("लोकेशन उपलब्ध नहीं।", "Location unavailable."));

/* ---------- mandi ---------- */
const COMM = [["Wheat", "गेहूँ", "Wheat"], ["Soyabean", "सोयाबीन", "Soybean"], ["Paddy(Dhan)(Common)", "धान", "Paddy"], ["Gram Dal", "चना दाल", "Gram dal"], ["Tomato", "टमाटर", "Tomato"], ["Onion", "प्याज", "Onion"], ["Potato", "आलू", "Potato"], ["Cotton", "कपास", "Cotton"], ["Maize", "मक्का", "Maize"], ["Mustard", "सरसों", "Mustard"]];
const STATES = [["Madhya Pradesh", "मध्य प्रदेश", "Madhya Pradesh"], ["Uttar Pradesh", "उत्तर प्रदेश", "Uttar Pradesh"], ["Rajasthan", "राजस्थान", "Rajasthan"], ["Maharashtra", "महाराष्ट्र", "Maharashtra"], ["Gujarat", "गुजरात", "Gujarat"], ["Punjab", "पंजाब", "Punjab"], ["Haryana", "हरियाणा", "Haryana"], ["Bihar", "बिहार", "Bihar"], ["Chhattisgarh", "छत्तीसगढ़", "Chhattisgarh"], ["Karnataka", "कर्नाटक", "Karnataka"], ["West Bengal", "पश्चिम बंगाल", "West Bengal"]];
function fillMandiOptions() {
  const keep = [$("mC").value, $("mS").value], f = (sel, arr, k) => { sel.innerHTML = arr.map(a => `<option value="${a[0]}">${lang === "hi" ? a[1] : a[2]}</option>`).join(""); if (k) sel.value = k; };
  f($("mC"), COMM, keep[0]); f($("mS"), STATES, keep[1]);
}
let lastMandi = null;
$("mGo").onclick = async () => {
  const btn = $("mGo"); btn.disabled = true; $("mOut").className = ""; $("mOut").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const q = new URLSearchParams({ commodity: $("mC").value, state: $("mS").value, district: $("mD").value.trim() });
    const r = await fetch("/api/mandi?" + q), d = await r.json(); if (!r.ok) throw new Error(d.error || "error");
    lastMandi = { d, commodity: $("mC").selectedOptions[0].textContent, state: $("mS").selectedOptions[0].textContent }; renderMandi(lastMandi);
  } catch (e) { $("mOut").innerHTML = `<div class="err">${esc(e.message)}</div>`; } finally { btn.disabled = false; }
};
function renderMandi({ d, commodity, state }) {
  const rs = (d.records || []).filter(r => r.modal_price);
  if (!rs.length) return ($("mOut").innerHTML = `<div class="insight">${L("सरकारी API में इस खोज के लिए अभी कोई रिकॉर्ड नहीं है। यह डेटा हर दिन मंडियों के रिपोर्ट करने पर अपडेट होता है, इसलिए सुबह अक्सर खाली रहता है। दोपहर/शाम को फिर देखें, या जिला खाली छोड़कर दूसरी फसल चुनें।", "The government API has no record for this search right now. It updates through the day as mandis report, so mornings are often empty. Try again in the afternoon/evening, or clear the district and try another crop.")}</div>`);
  const by = {}; rs.forEach(r => { const k = r.market + "|" + r.arrival_date; if (!by[k] || r.modal_price > by[k].modal_price) by[k] = r; });
  const a = Object.values(by).sort((p, q) => q.modal_price - p.modal_price), hi = a[0], lo = a[a.length - 1], avg = Math.round(a.reduce((s, r) => s + r.modal_price, 0) / a.length), max = hi.modal_price;
  const fm = n => "₹" + Math.round(n).toLocaleString("en-IN");
  $("mOut").className = ""; $("mOut").innerHTML = `
    ${d.cached ? `<div class="demo-banner">🕘 ${L("आज का नया डेटा अभी उपलब्ध नहीं। नीचे पिछला मिला हुआ असली सरकारी डेटा दिख रहा है (तारीख देखें)।", "Today's fresh data is not available yet. Showing the most recent REAL government data we received (see date).")}</div>` : ""}${d.demo ? `<div class="demo-banner">🧪 ${L("डेमो नमूना: ये असली भाव नहीं हैं। data.gov.in API key जुड़ने पर असली सरकारी भाव दिखेंगे।", "Demo sample: these are NOT real prices. Real government prices appear once a data.gov.in API key is set.")}</div>` : ""}
    <div class="kpis"><div class="kpi hl"><small>${L("सबसे ऊँचा (मॉडल भाव)", "Highest (modal)")}</small><b>${fm(hi.modal_price)}</b><small>${esc(hi.market)}</small></div><div class="kpi"><small>${L("औसत", "Average")}</small><b>${fm(avg)}</b><small>/ ${L("क्विंटल", "quintal")}</small></div><div class="kpi"><small>${L("सबसे कम", "Lowest")}</small><b>${fm(lo.modal_price)}</b><small>${esc(lo.market)}</small></div><div class="kpi"><small>${L("मंडियाँ", "Markets")}</small><b>${a.length}</b><small>${esc(hi.arrival_date)}</small></div></div>
    <div class="insight">💡 <b>${esc(commodity)} · ${esc(state)}:</b> ${L(`${esc(hi.market)} में भाव ${esc(lo.market)} से ${fm(hi.modal_price - lo.modal_price)}/क्विंटल ज़्यादा है। बेचने से पहले ढुलाई, मंडी शुल्क और गुणवत्ता का फ़र्क ज़रूर जोड़ें, यह पक्का बिक्री भाव नहीं है।`, `${esc(hi.market)} is ${fm(hi.modal_price - lo.modal_price)}/quintal above ${esc(lo.market)}. Subtract transport, mandi fees and quality differences before deciding; this is not a guaranteed sale price.`)}</div>
    <div class="sec">${L("मंडी के हिसाब से मॉडल भाव (₹/क्विंटल)", "Modal price by market (₹/quintal)")}</div>
    ${a.slice(0, 12).map((r, i) => `<div class="mb ${i === 0 ? "top" : ""}"><span>${esc(r.market)}<br><small>${esc(r.district)}</small></span><div class="tr"><i style="width:${Math.max(6, r.modal_price / max * 100)}%"></i></div><b>${fm(r.modal_price)}</b></div>`).join("")}
    <table><thead><tr><th>${L("मंडी", "Market")}</th><th>${L("किस्म", "Variety")}</th><th>${L("तारीख", "Date")}</th><th class="n">Min</th><th class="n">Max</th><th class="n">Modal</th></tr></thead><tbody>${a.slice(0, 15).map(r => `<tr><td>${esc(r.market)}</td><td>${esc(r.variety)}</td><td>${esc(r.arrival_date)}</td><td class="n">${fm(r.min_price || 0)}</td><td class="n">${fm(r.max_price || 0)}</td><td class="n"><b>${fm(r.modal_price)}</b></td></tr>`).join("")}</tbody></table>
    <p class="fine">${L("स्रोत", "Source")}: ${esc(d.source)} · ${L("प्राप्त", "fetched")} ${new Date(d.fetchedAt).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN")}. ${L("दैनिक थोक भाव; खेत पर मिलने वाला पक्का भाव नहीं।", "Daily wholesale prices; not a guaranteed farm-gate offer.")}</p>`;
}


/* ================= NEW: schemes, fertiliser calculator, voice assistant, offline ================= */
Object.assign(EN, {
  t4: "Fertiliser calculator", t4s: "Urea · DAP · MOP", t5: "Govt schemes", t5s: "Links + helplines",
  v_h: "Ask by voice", v_s: 'e.g. "wheat price?" · "weather in Bhopal" · "PM-KISAN scheme" · "how much urea"', v_ph: "or type here…", v_go: "Ask",
  s_h: "Fertiliser calculator (from your soil test report)", s_p: "Enter the N-P-K figures (kg per hectare) from your Soil Health Card or KVK/agriculture officer. The app only does the arithmetic to show how much urea, DAP and MOP are needed; it does not decide doses itself.",
  s_a: "Farm area", s_u: "Unit", s_go: "Calculate", s_e: "Enter N-P-K figures and calculate.", s_card: "🧪 Soil Health Card portal",
  g_h: "Government schemes and official links", g_p: "Before applying, check eligibility, dates and rules on the official website; they can change every season/year.", g_hl: "Helplines (this list also opens without internet)",
  rd_h: "What's next (Phase 2)", rd_p: "These bigger features will be piloted with real farmers, buyers and partners first, to keep trust and safety intact.",
  rd1: "Direct marketplace", rd1s: "Farmer to buyer, no middlemen", rd2: "Cold-storage booking", rd2s: "Before fruit and vegetables spoil", rd3: "Transport pooling", rd3s: "Village farmers share one truck", rd4: "Equipment rental", rd4s: "Tractors/harvesters from neighbours",
  rd5: "Agri-credit score", rd5s: "From sales and crop history", rd6: "QR traceability", rd6s: "Farm-to-fork visibility", rd7: "Satellite NDVI", rd7s: "Which part of the field is weak", rd8: "Earn from stubble/husk", rd8s: "Sell instead of burning"
});
const SCHEMES = [
  ["PM-KISAN", "पीएम-किसान", "Income support for eligible farmer families: ₹6,000 a year in three instalments, paid directly to the bank account.", "पात्र किसान परिवारों को साल में ₹6,000, तीन किस्तों में सीधे बैंक खाते में।", "https://pmkisan.gov.in"],
  ["PMFBY (Crop insurance)", "फसल बीमा (PMFBY)", "Insurance cover against crop loss from natural calamities, pests and disease. Premium rates and last dates are notified each season.", "प्राकृतिक आपदा, कीट और रोग से फसल नुकसान पर बीमा। प्रीमियम और अंतिम तारीख हर सीज़न तय होती है।", "https://pmfby.gov.in"],
  ["Soil Health Card", "मृदा स्वास्थ्य कार्ड", "Free soil test report with nutrient status and recommendations for your farm.", "खेत की मिट्टी की मुफ़्त जाँच रिपोर्ट, पोषक तत्वों और सिफारिशों के साथ।", "https://soilhealth.dac.gov.in"],
  ["Kisan Credit Card & more schemes", "किसान क्रेडिट कार्ड और अन्य योजनाएँ", "Find schemes you may qualify for (including Kisan Credit Card) and how to apply, in one government search portal.", "आप किन योजनाओं के पात्र हैं (किसान क्रेडिट कार्ड सहित) और आवेदन कैसे करें, एक सरकारी पोर्टल पर खोजें।", "https://www.myscheme.gov.in"],
  ["e-NAM (online mandi)", "e-NAM (ऑनलाइन मंडी)", "National online market platform connecting mandis, so farmers can see bids from many markets.", "देश की मंडियों को जोड़ने वाला ऑनलाइन बाज़ार, जहाँ कई मंडियों की बोली दिखती है।", "https://enam.gov.in"],
  ["AGMARKNET (mandi prices)", "AGMARKNET (मंडी भाव)", "Official daily mandi arrival and price reports.", "मंडियों की आवक और भाव की आधिकारिक दैनिक रिपोर्ट।", "https://agmarknet.gov.in"]
];
function renderSchemes() {
  $("gList").innerHTML = SCHEMES.map(s => `<div class="gc"><b>${esc(L(s[1], s[0]))}</b><p>${esc(L(s[3], s[2]))}</p><a href="${s[4]}" target="_blank" rel="noopener">${L("आधिकारिक साइट खोलें ↗", "Open official site ↗")}</a></div>`).join("");
}
let lastFert = null;
$("fGo").onclick = () => {
  const area = +$("fA").value, N = +$("fN").value || 0, P = +$("fP").value || 0, K = +$("fK").value || 0;
  if (!(area > 0)) return alert(L("क्षेत्रफल डालें।", "Enter the area."));
  if (!N && !P && !K) return alert(L("कम से कम एक N/P/K आँकड़ा डालें (Soil Health Card से)।", "Enter at least one N/P/K figure (from your Soil Health Card)."));
  const ha = $("fU").value === "acre" ? area * 0.4047 : area;
  const nT = N * ha, pT = P * ha, kT = K * ha, dap = pT / 0.46, nFromDap = dap * 0.18, urea = Math.max(0, nT - nFromDap) / 0.46, mop = kT / 0.60;
  lastFert = { ha, nT, pT, kT, dap, nFromDap, urea, mop }; renderFert();
};
function renderFert() {
  if (!lastFert) return; const f = lastFert, kg = n => Math.round(n * 10) / 10, bags = (n, size) => (n / size).toFixed(1);
  $("fOut").className = ""; $("fOut").innerHTML = `
    <div class="kpis fk"><div class="kpi hl"><small>${L("यूरिया", "Urea")} (46% N)</small><b>${kg(f.urea)} kg</b><small>≈ ${bags(f.urea, 45)} ${L("बोरी (45 kg)", "bags (45 kg)")}</small></div>
    <div class="kpi hl"><small>DAP (18-46-0)</small><b>${kg(f.dap)} kg</b><small>≈ ${bags(f.dap, 50)} ${L("बोरी (50 kg)", "bags (50 kg)")}</small></div>
    <div class="kpi hl"><small>MOP (60% K₂O)</small><b>${kg(f.mop)} kg</b><small>≈ ${bags(f.mop, 50)} ${L("बोरी (50 kg)", "bags (50 kg)")}</small></div></div>
    <div class="insight">🧮 ${L(`कुल ${f.ha.toFixed(2)} हेक्टेयर के लिए: N ${kg(f.nT)} kg, P₂O₅ ${kg(f.pT)} kg, K₂O ${kg(f.kT)} kg। DAP से ${kg(f.nFromDap)} kg नाइट्रोजन पहले ही मिल जाती है, इसलिए यूरिया उतना ही घटाया गया है।`, `For ${f.ha.toFixed(2)} hectare: N ${kg(f.nT)} kg, P₂O₅ ${kg(f.pT)} kg, K₂O ${kg(f.kT)} kg. DAP already supplies ${kg(f.nFromDap)} kg of nitrogen, so urea is reduced by that amount.`)}${f.nFromDap > f.nT ? " " + L("(DAP अकेले ही सिफारिश से ज़्यादा N दे रहा है, इसलिए यूरिया 0 है।)", "(DAP alone already exceeds the N target, so urea is 0.)") : ""}</div>
    <p class="fine">${L("यह सिर्फ़ गणित है। समय, किस्तों और जैविक खाद के लिए अपने KVK/कृषि अधिकारी से पूछें। बोरी का वज़न ब्रांड के अनुसार अलग हो सकता है।", "This is arithmetic only. Ask your KVK/agriculture officer about timing, split doses and organic manure. Bag sizes can vary by brand.")}</p>`;
}

/* ---- voice assistant: speech -> intent -> existing modules -> spoken answer ---- */
const VC = [["Wheat", ["गेहूं", "गेहूँ", "गेंहू", "wheat"]], ["Soyabean", ["सोयाबीन", "soybean", "soyabean"]], ["Paddy(Dhan)(Common)", ["धान", "चावल", "paddy", "rice"]], ["Gram Dal", ["चना", "gram"]], ["Tomato", ["टमाटर", "tomato"]], ["Onion", ["प्याज", "onion"]], ["Potato", ["आलू", "potato"]], ["Cotton", ["कपास", "cotton"]], ["Maize", ["मक्का", "maize"]], ["Mustard", ["सरसों", "mustard"]]];
function say(t) { $("vOut").textContent = t; if ("speechSynthesis" in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = lang === "hi" ? "hi-IN" : "en-IN"; speechSynthesis.speak(u); } }
async function handleVoice(text) {
  const t = String(text).toLowerCase().trim(); if (!t) return; $("vHeard").textContent = "“" + text + "”";
  const c = VC.find(([, ws]) => ws.some(w => t.includes(w)));
  const isWeather = /मौसम|बारिश|तापमान|weather|rain|temperature/.test(t), isPrice = /भाव|मंडी|कीमत|रेट|दाम|price|rate|mandi/.test(t);
  if (/योजना|सम्मान|बीमा|scheme|insurance|pm.?kisan|pmfby/.test(t)) { openTab("schemes"); return say(L("सरकारी योजनाएँ खोल दी हैं: पीएम-किसान, फसल बीमा, मृदा स्वास्थ्य कार्ड और ई-नाम। हर एक का आधिकारिक लिंक नीचे है।", "Opened government schemes: PM-KISAN, crop insurance, Soil Health Card and e-NAM, each with its official link.")); }
  if (/खाद|यूरिया|डीएपी|urea|dap|fertili[sz]er/.test(t)) { openTab("soil"); return say(L("खाद कैलकुलेटर खोल दिया है। अपने मिट्टी जाँच कार्ड के N, P, K आँकड़े डालें।", "Opened the fertiliser calculator. Enter the N, P, K values from your soil test card.")); }
  if (/बीमारी|रोग|पत्ती|फोटो|disease|leaf|photo/.test(t)) { openTab("crop"); return say(L("फसल डॉक्टर खोल दिया है। फोटो जोड़ें और AI से जाँच करवाएँ।", "Opened the Crop Doctor. Add a photo and run the AI check.")); }
  if (isWeather && !(c && isPrice)) {
    openTab("weather"); say(L("मौसम देख रहा हूँ…", "Checking weather…")); await geocodeAndLoad();
    if (!lastWeather) return say(L("मौसम की जानकारी नहीं मिली।", "Could not get the weather."));
    const x = lastWeather.d.daily, ac = farmActions(lastWeather.d)[0];
    return say(L(`${lastWeather.name} में अभी ${Math.round(lastWeather.d.current.temperature_2m)} डिग्री है। आज अधिकतम ${Math.round(x.temperature_2m_max[0])} और न्यूनतम ${Math.round(x.temperature_2m_min[0])} डिग्री। अगले 3 दिन बारिश ${((x.precipitation_sum[0] || 0) + (x.precipitation_sum[1] || 0) + (x.precipitation_sum[2] || 0)).toFixed(0)} मिलीमीटर। सलाह: ${ac[2]}।`, `In ${lastWeather.name} it is ${Math.round(lastWeather.d.current.temperature_2m)} degrees now. Today max ${Math.round(x.temperature_2m_max[0])}, min ${Math.round(x.temperature_2m_min[0])}. Rain next 3 days: ${((x.precipitation_sum[0] || 0) + (x.precipitation_sum[1] || 0) + (x.precipitation_sum[2] || 0)).toFixed(0)} mm. Advice: ${ac[2]}.`));
  }
  if (c || isPrice) {
    if (!c) return say(L("किस फसल का भाव? जैसे: गेहूं का भाव क्या है?", "Which crop? For example: what is the wheat price?"));
    openTab("mandi"); $("mC").value = c[0]; lastMandi = null; say(L("मंडी भाव खोज रहा हूँ…", "Looking up mandi prices…")); await $("mGo").onclick();
    if (!lastMandi) return say($("mOut").textContent || L("भाव नहीं मिला।", "Could not get prices."));
    const rs = (lastMandi.d.records || []).filter(r => r.modal_price).sort((p, q) => q.modal_price - p.modal_price);
    if (!rs.length) return say(L("अभी इस फसल के सरकारी रिकॉर्ड उपलब्ध नहीं हैं। दोपहर या शाम को फिर कोशिश करें।", "No government records for this crop right now. Try again in the afternoon or evening."));
    const hi = rs[0], lo = rs[rs.length - 1], n = Math.round;
    return say(L(`${lastMandi.commodity} का सबसे ऊँचा मॉडल भाव ${hi.market} में ${n(hi.modal_price)} रुपये प्रति क्विंटल है, और सबसे कम ${lo.market} में ${n(lo.modal_price)} रुपये। तारीख ${hi.arrival_date}। यह थोक भाव है, खेत का पक्का भाव नहीं।${lastMandi.d.demo ? " ध्यान दें, यह डेमो नमूना है।" : ""}`,
      `Highest modal price for ${lastMandi.commodity} is ${n(hi.modal_price)} rupees per quintal at ${hi.market}, lowest ${n(lo.modal_price)} at ${lo.market}. Date ${hi.arrival_date}. This is a wholesale price, not a guaranteed farm-gate price.${lastMandi.d.demo ? " Note: demo sample." : ""}`));
  }
  say(L('समझ नहीं पाया। ऐसे पूछें: "गेहूं का भाव क्या है", "भोपाल का मौसम", "पीएम किसान योजना", या "यूरिया कितना डालें"।', 'Sorry, I did not get that. Try: "wheat price", "weather in Bhopal", "PM-KISAN scheme" or "how much urea".'));
}
$("vForm").onsubmit = e => { e.preventDefault(); handleVoice($("vIn").value); $("vIn").value = ""; };
$("vMic").onclick = () => {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return say(L("इस ब्राउज़र में बोलकर पूछना उपलब्ध नहीं। Chrome में आज़माएँ, या बगल के बॉक्स में टाइप करें।", "Voice is not supported in this browser. Use Chrome, or type in the box."));
  const r = new R(); r.lang = lang === "hi" ? "hi-IN" : "en-IN"; r.interimResults = false; $("vMic").classList.add("rec"); $("vHeard").textContent = L("सुन रहा हूँ…", "Listening…");
  r.onresult = e => handleVoice(e.results[0][0].transcript);
  r.onerror = () => { $("vMic").classList.remove("rec"); say(L("आवाज़ सुनाई नहीं दी। माइक की अनुमति जाँचें और फिर कोशिश करें।", "Could not hear you. Check microphone permission and try again.")); };
  r.onend = () => $("vMic").classList.remove("rec"); r.start();
};

/* ---- offline ---- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
function netBanner() {
  let b = document.getElementById("offBar");
  if (!navigator.onLine) { if (!b) { b = document.createElement("div"); b.id = "offBar"; b.className = "offline"; document.body.appendChild(b); } b.textContent = L("📴 इंटरनेट नहीं है। योजनाएँ, हेल्पलाइन और खाद कैलकुलेटर चालू हैं।", "📴 You are offline. Schemes, helplines and the fertiliser calculator still work."); }
  else if (b) b.remove();
}
addEventListener("online", netBanner); addEventListener("offline", netBanner);

applyLang(); renderSchemes(); netBanner(); loadWeather(23.2599, 77.4126, "Bhopal, Madhya Pradesh");
