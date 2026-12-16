# Deploy kaise karein (Windows, ~15 minute)

## Step 1: Keys banayein (dono free)
1. **Gemini key:** https://aistudio.google.com/apikey -> Create API key -> copy.
2. **data.gov.in key:** https://www.data.gov.in -> Register/Login -> My Account -> "Generate API Key" -> copy.
   (Gemini key se mandi nahi chalti, ye alag key hai.)

## Step 2: Laptop par test (optional par achha)
1. Node.js 18+ install karein (nodejs.org).
2. Is folder mein `.env.example` ki copy banakar naam `.env` rakhein. Notepad mein dono keys paste karein, save.
3. PowerShell: `npm.cmd start` -> browser mein http://localhost:8080
   Upar "सेवा स्थिति" mein dono "चालू" dikhna chahiye (nahi to "डेमो मोड").

## Step 3: GitHub par daalein
1. github.com par naya **public** repo banayein: `krishisetu-ai`.
2. Is folder ki saari files upload karein (Add file -> Upload files). **`.env` kabhi upload na karein**. (`.gitignore` already rok deta hai, par drag-drop karte waqt `.env` mat chunna.)
3. Repo ka URL copy karein: ye R2 ka "GitHub repo URL" hai.

## Step 4: Render.com par deploy (free)
1. render.com -> GitHub se sign up -> **New + -> Web Service** -> apna repo chunein.
2. Runtime: Node. Build Command: khaali ya `echo ok`. Start Command: `node server.js`. Plan: Free.
3. **Environment** mein 2 variable jodein: `GEMINI_API_KEY` aur `DATA_GOV_API_KEY` (apni asli keys).
4. Deploy dabayein. 3-5 min baad URL milega, jaise `https://krishisetu-ai.onrender.com`. Ye aapka **deployed URL** hai.

## Step 5: Submit se pehle check
- URL kholkar: status "चालू", crop photo ek baar test, mandi (Wheat + Madhya Pradesh) test.
- Free Render 15 min inactive rehne par so jata hai, pehli baar kholne mein ~50 sec lagta hai. **Demo/judging se 2 minute pehle URL khol lein.**
- Mandi mein "rikord nahi mila" aaye to jila khaali chhodein ya dusra state/fasal chunein.

## Step 6: Unstop R2 form
GitHub repo URL + LinkedIn post link + Deployed URL (LINKEDIN_POST.md dekhein). Deadline: 21 Dec, 5 PM.

---
# Agar Render par mandi "fetch failed" aaye (data.gov.in cloud server ko block kar sakta hai)
Aapke laptop (India) se data.gov.in chalta hai, par Render ka server bahar hai. Isliye ek baar laptop par asli data ka "snapshot" bana lein:
1. Laptop par, is folder ke PowerShell mein: `npm.cmd run snapshot` (1-3 minute lagte hain; `.` = data mila, `-` = us waqt data nahi).
2. Isse `data/mandi-snapshot.json` file banegi. Use GitHub repo ke `data` folder mein upload karein.
3. Render apne aap dobara deploy karega. Ab Render par mandi mein asli data (us tareekh ke saath) dikhega, upar peela banner "pichhla mila hua asli data" ke saath.
Snapshot mein sirf asli sarkari records hote hain, kuch banaya hua nahi. Din mein jab data.gov.in chalega to naya data pehle dikhega.
Behtar hai ki snapshot shaam (3-6 baje) ko banayein, jab zyada mandiyon ka data aa chuka ho. Demo se pehle ek baar dobara bana lein.

# Gemini "high demand" error
Yeh Google ki taraf se kuch der ki bheed hai. Naye code mein server khud 3 baar dobara koshish karta hai, phir doosre model (gemini-3.5-flash) par jata hai.
