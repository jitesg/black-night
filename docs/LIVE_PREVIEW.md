# Live preview — laptop + "InvestSuite Dev" APK

बनाते समय बदलाव फ़ोन पर 1–2 सेकंड में दिखें, बिना नई APK के।

**कैसे काम करता है:** "InvestSuite Dev" एक अलग app है (debug build, package `….dev`)। यह असली InvestSuite के **साथ** install होता है —
असली app का data नहीं छूता, Dev app का अपना अलग (ख़ाली) data रहता है। Dev app अपना code (JS) laptop पर चल रहे Metro से लेता है।
Code बदलते ही (`git pull`) Metro फ़ोन को नया code भेज देता है।

नया native हिस्सा (नया package, permission, plugin) आए तो Dev APK दोबारा बनानी होगी — Claude बता देगा।

## एक बार की तैयारी (Windows laptop)

1. **Node.js 22 LTS** — nodejs.org से download करके install करें (सब Next)।
2. **Git** — git-scm.com से download करके install करें (सब Next)।
3. Start menu में **"Command Prompt"** खोलें और ये चलाएँ (हर लाइन के बाद Enter):
   ```
   npm install -g pnpm@10.28.0
   cd %USERPROFILE%\Documents
   git clone https://github.com/jitesg/black-night.git
   cd black-night
   git checkout claude/app-apk-build-upbmwa
   pnpm install
   ```
   `git clone` पर GitHub login की खिड़की खुले तो अपने GitHub account से login करें।
4. फ़ोन पर **InvestSuite-Dev.apk** install करें (Claude भेजेगा)।

## हर बार (live preview चालू करना)

1. Laptop और फ़ोन **एक ही Wi-Fi** पर हों (या फ़ोन का hotspot laptop से जोड़ें)।
2. Command Prompt में:
   ```
   cd %USERPROFILE%\Documents\black-night
   pnpm dev:phone
   ```
   पहली बार Windows Firewall पूछे तो **Allow** (Private network) दबाएँ।
3. स्क्रीन पर **QR code** आएगा। फ़ोन पर **InvestSuite Dev** खोलें → "Scan QR code" → QR scan करें
   (या सूची में laptop का नाम दिखे तो उसी पर tap करें)। पहली बार खुलने में 1–2 मिनट लगते हैं।

## Claude का नया बदलाव देखना

Metro वाली खिड़की खुली रहने दें। **दूसरी** Command Prompt खोलें:
```
cd %USERPROFILE%\Documents\black-night
git pull
```
फ़ोन पर app अपने-आप नया हो जाएगा। न हो तो फ़ोन हिलाएँ (shake) → **Reload**।
`pnpm-lock.yaml` बदला हो (Claude बताएगा) तो `git pull` के बाद `pnpm install` भी चलाएँ और Metro (Ctrl+C) दोबारा `pnpm dev:phone`।

## दिक्कत हो तो

- फ़ोन laptop से नहीं जुड़ रहा (अलग Wi-Fi / ऑफिस नेटवर्क): `pnpm dev:phone --tunnel` (internet से जुड़ता है, थोड़ा धीमा)।
- पुराना code दिख रहा: Metro बंद (Ctrl+C) करके `pnpm dev:phone --clear`।
- Dev app ख़ाली है: Settings → Developer options → 🧪 टेस्ट डेटा से नमूना data भरें।
- लाल error स्क्रीन: उसकी फ़ोटो Claude को भेजें।
