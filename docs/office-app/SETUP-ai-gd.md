# AI GD लेखक — Supabase function ai-gd-writer (एक बार)

GD सूची → "✨ AI से GD लिखें" इसी function से चलता है। Claude key वही है जो स्मार्ट चालानी में डाली थी (ANTHROPIC_API_KEY) —
दोबारा नहीं डालनी। SQL 005 भी पहले से चला हुआ है (रोज़ की सीमा दोनों बटन मिलकर: एक फ़ोन 30, पूरा app 300)।

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. नाम ठीक यही: **ai-gd-writer**
3. पहले से लिखा code हटाकर `docs/office-app/functions/ai-gd-writer/index.ts` की पूरी लिखावट चिपकाएँ → **Deploy**.
   "Verify JWT" चालू ही रहने दें।
4. फ़ोन पर GD → ✨ AI से GD लिखें → प्रकार चुनें → बात लिखें → **GD लिखें**।
   Logs: Edge Functions → ai-gd-writer → Logs (`missing secret` = key का नाम गलत; `quota` = SQL 005 नहीं चला)।

नियम कहाँ से: अधिकारी की gd-entry-writer skill — `docs/gd-ai/SKILL.md` (function के SYSTEM में, नाम / थाना सेटिंग से) और
`docs/gd-ai/entry-types.md` (`assets/gd-ai/gd_guide.json`; बदलें तो `python3 -I scripts/gd_ai/build_guide.py` चलाएँ)।
v2 से गाइड और नमूने **function के अंदर** हैं — app सिर्फ़ प्रकार और बात भेजता है। गाइड / नमूने / `src/lib/gdAiPick.ts` बदलें तो
`node scripts/gd_ai/build_function.mjs` चलाएँ (function फ़ाइल के आख़िर वाला GENERATED हिस्सा बदल जाता है), फिर सिर्फ़ deploy — नई APK नहीं।

## Model
यह function अभी **claude-sonnet-5-5** पर चलता है (अधिकारी: 23/12 असली खर्च नापना है; हर प्रकार के साथ सिर्फ़ उसकी ज़रूरी गाइड + सबसे
मिलते 3 नमूने जाते हैं, नियम 5 मिनट cache होते हैं)। सस्ता करना हो तो Secrets में `GD_AI_MODEL` = `claude-haiku-5-5` — code बदले बिना। बदलना हो तो Supabase Secrets में `GD_AI_MODEL` डालें — चालानी / AI सहायक वाला `AI_MODEL` इससे नहीं बदलता।
