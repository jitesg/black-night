# AI सहायक (🤖) — Supabase function ai-copilot (एक बार)

🤖 बटन वाला AI सहायक अब सिर्फ़ Claude से चलता है (Gemini key / पुराना ai-copilot-provider हटा)। Claude key वही है जो स्मार्ट चालानी
में डाली थी (ANTHROPIC_API_KEY) — दोबारा नहीं डालनी। SQL 005 पहले से चला हुआ है (रोज़ की सीमा तीनों AI मिलाकर: एक फ़ोन 30, पूरा app 300)।

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. नाम ठीक यही: **ai-copilot**
3. पहले से लिखा code हटाकर `docs/office-app/functions/ai-copilot/index.ts` की पूरी लिखावट चिपकाएँ → **Deploy**.
   "Verify JWT" चालू ही रहने दें।
4. फ़ोन पर 🤖 → सवाल पूछें। Logs: Edge Functions → ai-copilot → Logs (`missing secret` = key का नाम गलत; `quota` = SQL 005 नहीं चला)।

क्या भेजा जाता है (अधिकारी का नियम, `src/ai/copilotSafeContext.ts`): खुले मुकदमे की धारा, अपराध का प्रकार, कार्यवाहियों के नाम व
उनकी स्थिति, और कानून / फर्द की जानकारी। नहीं जाता: मु0अ0सं0, किसी का नाम, पता, मोबाइल, तारीखें, कार्यवाही का लिखा हुआ, केस डायरी।
सवाल में अधिकारी ख़ुद जो लिखे, वह जाता है।
