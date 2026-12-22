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
`docs/gd-ai/entry-types.md` (ऐप `assets/gd-ai/gd_guide.json` में; बदलें तो `python3 -I scripts/gd_ai/build_guide.py` चलाएँ)।

## Model
यह function **claude-haiku-5-5** पर चलता है (सस्ता; app अपने GD नमूनों में से सबसे मिलते 3 नमूने साथ भेजता है)। बदलना हो तो Supabase Secrets में `GD_AI_MODEL` डालें — चालानी / AI सहायक वाला `AI_MODEL` इससे नहीं बदलता।
