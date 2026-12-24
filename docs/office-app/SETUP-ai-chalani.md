# AI से चालानी — Supabase सेटअप (मालिक खुद करेंगे, एक बार)

Claude की key **सिर्फ़ Supabase की Secrets में** रहेगी — app, GitHub या chat में कभी नहीं।
app रफ़ text Supabase function को भेजता है → function key लगाकर Claude से खाने अलग करवाता है → जवाब app को।

## कदम 1 — गिनती वाली टेबल (SQL)
Supabase dashboard → बाएँ **SQL Editor** → **New query** → `sql/005_ai_usage.sql` की पूरी लिखावट चिपकाएँ → **Run**।
नीचे **"005 पूरा"** आना चाहिए। (दोबारा चलाने से कुछ नहीं बिगड़ता।)

## कदम 2 — function बनाएँ
1. बाएँ **Edge Functions** → **Deploy a new function** → **Via Editor**।
2. नाम ठीक यही लिखें: **ai-chalani-extract**
3. पहले से लिखा सारा code हटाएँ → `functions/ai-chalani-extract/index.ts` की पूरी लिखावट चिपकाएँ → **Deploy function**।
4. function की settings में **"Verify JWT" / "Enforce JWT verification" चालू (ON)** रहे (पहले से चालू होता है)।
फ़ोन पर पूरी फ़ाइल copy न हो तो बताइए — 2 हिस्सों में भेज दूँगा।

## कदम 3 — Claude की key Secrets में डालें
1. **Edge Functions** → **Secrets** (या Project Settings → Edge Functions → Secrets)।
2. **Add new secret** → Name: **ANTHROPIC_API_KEY** → Value: platform.claude.com → API Keys से बनी key → **Save**।
3. (वैकल्पिक) **AI_USER_DAILY_CAP** = एक फ़ोन रोज़ कितनी बार (न डालें तो 30), **AI_DAY_CAP** = पूरे app का रोज़ (न डालें तो 300)।

key किसी को न भेजें, मुझे भी नहीं। कभी key बाहर चली जाए तो platform.claude.com पर उसे **Delete** करके नई बनाएँ और यहीं बदल दें —
नई APK की ज़रूरत नहीं।

## कदम 4 — खर्च की सीमा (सलाह)
platform.claude.com → **Billing / Limits** → महीने की खर्च सीमा, जैसे **$5**। (एक बार अलग करने में ≈ 5–10 पैसे।)

## कदम 5 — जाँच
app में "✨ AI से अलग करें" वाली APK आने के बाद पहली बार चलाएँ। **Edge Functions → ai-chalani-extract → Logs** में हर बार
एक लाइन दिखेगी; लाल error आए तो उसकी फ़ोटो भेजें। (dashboard का "Test" बटन काम नहीं करेगा — function सिर्फ़ फ़ोन के login से चलता है।)

## नया version (v2 — "AI चालानी सहायक": type पहले, वर्तनी सुधार, 🔄 दोबारा लिखवाएँ)
function का code बदला है — **एक बार फिर deploy करें** (SQL और key दोबारा नहीं):
1. **Edge Functions** → **ai-chalani-extract** → **Code** (Edit) खोलें।
2. सारा पुराना code हटाएँ → नए `functions/ai-chalani-extract/index.ts` की पूरी लिखावट चिपकाएँ → **Deploy**।
पुराना function भी चलता रहेगा (खाने अलग होंगे), पर वर्तनी सुधार और "🔄 दोबारा लिखवाएँ" सिर्फ़ नए से — पुराने पर app बताएगा
"Supabase का ai-chalani-extract पुराना है"।

## नया version (v3 — AI विवाद-विवरण, ✏️ विवरण दोबारा लिखवाएँ)
फिर से वही 2 कदम: **ai-chalani-extract** → Code → पुराना हटाएँ → नया `index.ts` चिपकाएँ → **Deploy**।
- अब AI चालानी का सिर्फ़ एक हिस्सा लिखता है: "… के मध्य ____ ।" वाला विवाद का विवरण (आपकी पहले सहेजी चालानियों की शैली में —
  उनके नाम / गाँव फ़ोन पर ही ……… से छिपा दिए जाते हैं)। धारा, निवेदन, 135(3), 130 नोटिस हमेशा app के तय प्रारूप से।
- "✏️ विवरण दोबारा लिखवाएँ" = सिर्फ़ वही हिस्सा दोबारा (Haiku, लगभग 2–5 पैसे)।
- पुराना (v2) function चलता रहेगा — तब विवरण प्रारूप वाला तय वाक्य रहेगा, और "विवरण दोबारा लिखवाएँ" पर app बताएगा कि function पुराना है।

## नया version (v4 — 170 गिरफ्तारी चालानी)
फिर से वही 2 कदम: **ai-chalani-extract** → Code → पुराना हटाएँ → नया `index.ts` चिपकाएँ → **Deploy**।
- स्मार्ट चालानी में ऊपर "170 गिरफ्तारी चालानी" चुनें → AI नाम-पता अलग करता है और प्रारूप के 1–6 खानों में सिर्फ़ ……… भरता है
  (बाकी शब्द app के प्रारूप के; कोई शब्द बदला तो app वह खाना प्रारूप वाला ही रखता है)। एक चालानी लगभग 5–10 पैसे (Haiku)।
- पुराना (v3) function रहे तो 170 पर app बताएगा "Supabase का ai-chalani-extract पुराना है" और बिना AI के बनाएगा।

## सुरक्षा (सरल शब्दों में)
| बात | कैसे |
|---|---|
| key | सिर्फ़ Supabase Secrets में; app में नहीं |
| कौन चला सकता | सिर्फ़ InvestSuite app में login फ़ोन (Supabase session) |
| खर्च | एक फ़ोन रोज़ 30 बार, पूरा app रोज़ 300 बार; text 2000 अक्षर तक; सबसे सस्ता मॉडल (Claude Haiku) |
| क्या जाता है | सिर्फ़ अधिकारी का लिखा रफ़ text; AI सिर्फ़ खाने अलग करता है — चालानी app का अपना प्रारूप बनाता है |
| गिनती | टेबल ai_usage — फ़ोन न देख सकते न बदल सकते (सिर्फ़ function) |

जाँचा गया: `bash scripts/office/test_sql.sh` (local Postgres) — फ़ोन की सीमा, पूरे app की सीमा, फ़ोन से टेबल / function बंद।
