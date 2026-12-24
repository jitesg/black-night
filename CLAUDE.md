# InvestSuite — notes for Claude

Police investigation assistant (Hindi/English), built with Expo SDK 55 / React Native 0.83
(new architecture, Hermes), expo-router, NativeWind v4, expo-sqlite. Originally exported
from the MeDo AI builder (v1.0.583); development now continues here.

Hand-over / new developers: start with `docs/DEVELOPER_GUIDE.md` (structured English map of the code); this file is the
detailed working log. Keep the guide up to date when the architecture changes.

## Working rules (from the owner)
- Talk to the owner in simple Hindi/Hinglish; they test on a real Android phone.
- Never change existing features unless asked.
- **Do NOT build an APK on your own.** Fix bugs, commit, push, then ASK
  "APK बनाऊँ?". Build only after a yes.
- Work on branch `claude/app-apk-build-upbmwa`.
- Samples in BATCHES (owner: "एक बार में करो कई काम"): ONE HTML with several screens, each A / B (+ 🌗 dark toggle); the owner answers
  once ("1A 2B 3A"); apply all, run the checks, ONE commit + push, then ask "APK बनाऊँ?" once.
- Samples (owner: "सैंपल भी भेजा करो"): every sample / design preview is SENT as a file (SendUserFile, HTML in the scratchpad) — not only
  described in the reply.
- Owner's standing prompt (act like this EVERY time) — expert full-stack developer + UI/UX front-end designer for this Android app:
  1. Strict scope: change only the code / logic / UI the owner asked for; never rename existing variables or rework working logic or
     structure without the owner's permission.
  2. UI/UX + theme: stick to the app's colours (THEME primary / secondary / background / foreground tokens, light + dark); pixel-perfect,
     consistent padding, margins and alignment for cards, buttons and inputs — professional look.
  3. Security first: safe local storage, secure API handling, robust auth; no data leaks or insecure data passing.
  4. Performance: lightweight, fast code; efficient state (no needless re-renders, freezes or memory leaks).
  5. Output: clean, commented, ready code; short, to-the-point explanations; say exactly which file / place changed
     (here Claude edits + commits the files itself, so name the files and what changed in each).

## Building the APK (only when the owner says yes)
- Workflow: `.github/workflows/build-apk.yml` (prebuild → build worklets native lib
  first → `assembleRelease` → GitHub release `apk-build-<run_number>`).
- Start it with the GitHub MCP tool `actions_run_trigger` (method `run_workflow`,
  workflow `build-apk.yml`, ref `claude/app-apk-build-upbmwa`). Pushing a `build-*`
  tag also works, but tag pushes are blocked by the sandbox proxy.
- TESTING phase (owner): build arm64-v8a only; BEFORE RELEASE build both (`abis` = `armeabi-v7a,arm64-v8a`).
- Faster builds (owner): only arm64-v8a by default (workflow_dispatch input `abis`, e.g. `armeabi-v7a,arm64-v8a` for old 32-bit phones) +
  `gradle/actions/setup-gradle` cache + `--build-cache`. Took ~15–20 min with both CPU types. Then send the link
  `https://github.com/jitesg/black-night/releases/download/apk-build-<n>/InvestSuite.apk`
  AND download it into the scratchpad and send the file (SendUserFile) — the owner
  sometimes can't download from GitHub on the phone.
- The Android SDK can't be downloaded in the sandbox; native code is only compiled in CI.

- Live preview (owner, laptop + Dev APK): `expo-dev-client` dep; APP_VARIANT=dev (app.config.ts) = "InvestSuite Dev", package `<id>.dev`,
  scheme investsuitedev — installs next to the real app (own data). CI `variant: dev` → assembleDebug → InvestSuite-Dev.apk (release
  builds get dev-launcher's disabled stub). Laptop: `pnpm dev:phone` (scripts/dev-start.mjs sets APP_VARIANT=dev, `expo start --dev-client`);
  owner's Hindi steps docs/LIVE_PREVIEW.md. After pushing JS changes tell the owner "git pull" (and `pnpm install` when the lockfile changed);
  a new native dep / plugin / permission → a new Dev APK.

## Checks before every push
- `npx tsc --noEmit -p .` (filter to changed files), `npx eslint <files>`
- `CI=1 npx expo export --platform android --output-dir <scratchpad>/export`
- If you run `expo prebuild` locally, delete `android/` afterwards and restore
  package.json scripts (prebuild rewrites them) — keep the `expo-intent-launcher` dep.

## Android lessons already learned (don't regress)
- NativeWind dark vars must be under `.dark:root` in `src/global.css`.
- Edge-to-edge: `KeyboardInsetView` pads the root for the keyboard AND always by the bottom inset (screens stay above
  the navigation bar) — screens must not add `insets.bottom` again. Modals are separate windows: their outermost view
  pads by `NAV_BAR_INSET` (`src/lib/navBarInset.ts`). NAV_BAR_INSET is a LIVE export (owner's bug build 46: the one-time start-up reading
  was 0 on his phone → "कैसे भरें", the full-screen editor, वाक्यांश लाइब्रेरी … slid under the 3 buttons): KeyboardInsetView calls
  `setNavBarInset(insets.bottom)` every render; read it inside render, never copy it into a module-level constant / StyleSheet.
- docx export: use `Packer.toBase64String` (no Node Buffer on device).
- expo-notifications needs typed triggers. Reminder sound = Android CHANNEL (immutable): one channel per sound (`reminder_v2_*`, `app_alerts_v2`); bundled sounds in `assets/sounds`; exact-alarm permissions in app.json.
- Reminders module (v3): `reminderPlanner.ts` (pure rules: main/early/nag/snooze, test with `node --experimental-strip-types`), `reminderService.ts` (DB ↔ alarms, resync on app start/foreground), `reminderNotifications.ts` (channels, settings intents), `reminderActions.ts` + `reminderBackgroundTask.ts` (snooze/done buttons work with app closed; task defined in root `index.ts`, which is package.json `main`). Screens: `reminders/index|add|health`.
- Picked files/photos: copy with `persistPickedFile` (cache can be cleared); open
  with `openFile` (ACTION_VIEW intent).
- Dialog buttons: `AlertDialogAction/Cancel` wrap labels in the themed Text.
- AlertDialog width (owner): the NativeOnlyAnimatedView inside AlertDialogOverlay has `width: '100%'` — without it a dialog with short text
  (a menu) shrank to its content and opened narrow. AlertDialogFooter is flex-col-reverse: write buttons in REVERSE of the on-screen order.
  (The old प्रार्थना पत्र long-press AlertDialog menu is gone — see the list card design B below.)
- Flexible multi-line boxes (owner): `<Input autoGrow>` (multiline only) = min 2 lines, no numberOfLines, scrollEnabled false → the box grows
  with its text (page scrolls); FormatKeyInput `autoGrow` passes it to multiline format fields (else the old fixed 5 lines). Opted in: formats/fill,
  prarthna-patra + nyayalay fill-format, nyayalay/add, हल्का (add-gp, add-hamlet, add-person, add-religious, add-shop, add-institution),
  knowledge add-checklist / add-guide, sys-format-manager + sys-knowledge-manager editors. NOT मुकदमा (add-fir, details) and NOT the केस डायरी
  कार्यवाही panel (owner) — they keep the fixed height.
  EXCEPT the मुकदमा धारा box (owner): add-fir + details tab `<Input type="multiline" autoGrow autoGrowMinLines={1}>` — starts at 1 line, grows with the धारा.
- `plugins/withHighRefreshRate.js` requests the max display refresh rate.
- Tablet / Bluetooth keyboard keys (owner, sample क; Ctrl+N left out): `plugins/withHardwareKeys.js` adds MainActivity.dispatchKeyEvent — a typing
  box / editor WebView focused (onCheckIsTextEditor) → untouched; else ↓ ↑ (15 %), PgDn / PgUp / Space / Shift+Space (85 %), Home / End (MOVE_HOME /
  MOVE_END, never system HOME) scroll the top-most visible vertical ScrollView ≥ 25 % of the window (ReactScrollView → `reactSmoothScrollTo` so Fabric
  state stays in step); Ctrl+F / "/" → DeviceEventEmitter "investsuiteHardwareKey" {kind:'search'} → `src/lib/hardwareKeys.ts` (started in index.ts) →
  `focusCurrentSearch` (`src/lib/searchFocusRegistry.ts`, pure; SearchBar adds itself while its screen is focused via NavigationContext focus/blur;
  tests scripts/test_hardware_keys.ts). Esc not touched (Android: unused Esc = Back). Modals (own windows) not reached. Native → needs a new APK.
- Orientation (owner, option ख "phone खड़ा, tablet घूमे"): app.json `"orientation": "default"` (was "portrait" — tablets could not turn) +
  `src/lib/orientationPolicy.ts` (imported from index.ts, both apps): smallest screen side < 600 dp → `expo-screen-orientation` lockAsync
  PORTRAIT_UP, else unlockAsync; re-checked on Dimensions change (foldables). Rule pure `src/lib/screenSize.ts` (tests scripts/test_screen_size.ts).
  Dep expo-screen-orientation ~55.0.20 (native → needs a new APK). Screens are portrait-first; wide-landscape tweaks per screen when the owner sends
  tablet screenshots.
  Tablet layout (owner: Home = B, all other screens = A; "सूची + विवरण" later after a tablet test): `(app)/_layout.tsx` Stack contentStyle
  `paddingHorizontal = sidePadding(w, h)` (screenSize.ts: 0 on phones, else centres the content at CONTENT_MAX_DP 720; sides = background colour);
  `home` own contentStyle — `homeTwoColumns` (large screen and width ≥ 900) → 1040 dp and home.tsx shows two columns (left मेरा काम + त्वरित
  कार्य, right और काम + कार्य जारी रखें + स्मरणपत्र), else one column like the phone; `map` full width. Tests in scripts/test_screen_size.ts.
  NOW "सूची + विवरण" (owner, samples approved — M3 list-detail; replaces the 720 / 1040 centring on a tablet LYING down): `splitView` (large
  screen and width ≥ SPLIT_MIN_DP 840; standing tablet keeps the centred 720, phones nothing) → `(app)/_layout.tsx` = row: left pane
  `splitPaneWidth` (30 %, 280–400 dp) + the Stack on the right (no side padding). Pane by route (`src/lib/splitPane.ts`, pure, tests in
  test_screen_size.ts): mukadma/* → `components/split/FirListPane.tsx` (← home, title + count, + FIR जोड़ें, same search / ⚙︎ स्थिति + क्रम as the
  phone list, compact rows FIR tile · मु0अ0सं0 + स्थिति · वादी · अपराध · धारा · केस डायरी लंबित chip, open one marked; re-reads on every route change);
  map / app-lock → none; everything else → `components/split/AppMenuPane.tsx` (officer + थाना, डैशबोर्ड · मुकदमा … हल्का · ज्ञान / प्रारूप / हाल के
  कार्य · सेटिंग्स, counts from Home via `src/lib/menuCounts.ts` — amber, red when some are late). A pane tap = ONE router action (`menuMove` /
  `firMove`: push from Home / the list, replace the open item / module, dismissTo Home or the same module root — `paneGo`). mukadma/index on split =
  "बाईं सूची से कोई मुकदमा चुनें" (fir.list.splitPickTitle / splitPickDesc). Home on split: no ☰ (DashboardHeader onMenuPress optional), hero
  greeting left + date / थाना right, 6 quick actions in one line, two equal columns (मेरा काम + और काम | स्मरणपत्र + कार्य जारी रखें; empty →
  `EmptyNote` home.allClearTitle / noContinueTitle), text / icons × SPLIT_HOME_SCALE 1.15 via `components/home/HomeScale.tsx` (`useHomeType` =
  designTokens `scaleType`, `useHomeScale`). Other modules get their own list pane later, one by one with a sample (owner).
  AppMenuPane = the phone drawer's parts too (owner): profile card ALWAYS (name + "थाना · जनपद", empty settings → officerDefault + green
  "प्रोफ़ाइल भरें" drawer.fillProfile → सेटिंग्स), "त्वरित पहुँच" ⭐ chips = usePinnedItems (shared with the drawer; tap opens, long press unpins),
  long press on a module row pins / unpins it (ids as the drawer: prarthna-patra → 'prarthna'; toast drawer.pinnedToast / unpinnedToast; ⭐ on the row).
  Hindi cut on home (owner's tablet photo "मेरा", "✓ मही…", "बीट बु…"): HomeTitle / QuickAction / segment / ReminderCard one-line texts now
  numberOfLines 1 + textBreakStrategy "simple" (QuickAction label alignSelf stretch).
  Home section names NOW (owner): "त्वरित कार्य" (home.startNew, was नया काम शुरू करें), "मेरी प्रगति" (home.prod.title, was मेरा काम),
  "दैनिक कार्यवाही" (home.summary.title, was और काम); en Quick actions / My progress / Daily work.
- App icon (owner chose B of 3 flat samples, from the owner's "officer at desk" picture): officer with star cap behind a laptop, cup + files,
  brown gradient — source `assets/icon.svg` → icon.png (1024), adaptive-icon-bg.png (gradient), adaptive-icon.png (figure scaled 0.66 into the
  safe zone, transparent), favicon.png (48). Rendered with Playwright (file:// svg with width/height). Office app keeps its own icon.
- Release builds silence console.log/info/debug (`src/lib/debugLogStore.ts`).
- Report print layout (fixed A4): `src/lib/printLayout.ts` — `renderTextForPrint` (letters → one sheet per
  सेवा में letter; other text → `doc-plain` sheet: note/title/paras/signature), `LETTER_FIT_SCRIPT` shrinks
  each sheet to fit 297mm (min 10pt, owner's choice; longer text flows to a 2nd page; no Kokila (phones) → line-height 1.5); margins 0.5 inch (12.7mm) all sides; used by formats/fill and DocumentEditor print preview. Tests `scripts/test_print_layout.ts`.
- केस डायरी लंबित alert: rules `src/lib/caseDiaryGap.ts` (day 7 after the last diary / FIR date, 9 AM daily,
  15-day warning; tests `scripts/test_case_diary_gap.ts`), scheduler `caseDiaryGapService.ts` (cancel + reschedule
  `kind: cd_gap`; run from syncAppNotifications and after case diary / FIR changes via lazy import in the repos),
  tap → `/(app)/mukadma/<firId>/case-diary` (root `_layout.tsx`), setting `notifCaseDiaryGap`, badge in mukadma list.
- Home hero card (owner, design C): greeting by time (`home.greetName` / `greetOfficer` + greetingMorning < 12 / helloWord < 17 / greetingEvening),
  one line "📅 <date> · 📍 थाना, जनपद" (`heroDate`: Hindi day / month names by hand, English via toLocaleDateString); the "सक्रिय जांच" box and
  "सभी देखें" removed (same count = लंबित FIR tile). Home "कार्य जारी रखें" / स्मरणपत्र rows follow the app language (home.activity.*,
  home.reminderModule.*, crimeTypeLabel(…, 'en')), reload on a language change.
- Home "सारांश" (owner, design F — was "आज का सारांश" with 6 plain tiles whose numbers were mostly not today's): `components/home/SummaryBento.tsx`
  = bento tiles with module-colour gradients drawn by react-native-svg (no expo-linear-gradient): big लंबित मुकदमे (+ bar "कुल n में से" from
  mukadma.total) | चालू न्यायालय कागज़ / लंबित प्रार्थना पत्र, निरोधात्मक | रिपोर्ट इस हफ़्ते · आज n, full-width आज की GD; i18n home.summary.*; each
  tile opens its module (same routes as before). The old StatCard is gone.
- Home "मेरी उत्पादकता" (owner, design P1 — placed right under the hero card; replaced the old उत्पादकता card — new-record counts of all modules + a red समापन दर): only मुकदमा /
  न्यायालय / प्रार्थना पत्र, इस हफ़्ते / इस महीने switch, one row each "मिले / दर्ज n · निस्तारित / ख़त्म m · बाकी k" + ring %, green strip
  "कुल उत्पादकता · done / got · p%". Rules `src/lib/productivity.ts` (pure; tests `scripts/test_productivity.ts`): got = created_at (मुकदमा,
  न्यायालय) / date_of_receipt (PP); done = finished_at (new columns firs / nyayalay_documents, set by DB triggers trg_<t>_finished_at /
  trg_<t>_reopened on status changes; older rows → updated_at) / disposal_date (PP); % capped at 100. Data `DashboardData.prod`; UI
  `components/home/ProductivityCard.tsx`; i18n home.prod.*.
- Home merged (owner): "मेरा काम" (ProductivityCard, under the hero) rows also carry an amber pill "कुल लंबित n" (all pending, old papers too;
  मुकदमा "n / total") — prop `pending` from today.activeCase / mukadma.total / activeCourtDocs / pendingPrarthnaPatra; row text starts with the period
  word. The "सारांश" bento lost its मुकदमा / न्यायालय / प्रार्थना पत्र tiles → section "और काम" = one row of 3 gradient tiles (निरोधात्मक, रिपोर्ट इस
  हफ़्ते · आज n, आज की GD) in SummaryBento. No number is shown twice.
  Gradient tiles (owner's build 47 bug): never size an Svg with "100%" inside a tile on Android — it drew a fixed default box (colour only
  top-left, white text lost). Tile measures itself (onLayout) and draws the Svg at that pixel size, with backgroundColor = the first colour meanwhile.
- Home "स्मरणपत्र" (owner, sample approved): `components/home/ReminderCard.tsx` (both home layouts; old ReminderRow gone) — groups "⚠ समय निकला · n"
  (EVERY overdue न्यायालय / प्रार्थना पत्र paper, oldest first — dashboardRepo was `days >= -1`, so a paper 2+ days late vanished from home) and
  "📅 आने वाले · n" (today … 14 days); row = module tile न्या / प्रा (PP blue), type bold · reference · "अंतिम तिथि dd/mm/yyyy", chip red "n दिन ऊपर" /
  amber "आज" / blue "n दिन बाकी"; max 6 rows, "सब देखें ›" + "+n और …" → सूचनाएँ. ReminderItem got kind / ref / deadline; court reference =
  `courtRef` (court name → वाद सं0 → मु0अ0सं0 → title; none → no "— —", title = type only — also in the overdue list). PendingTaskTool takes
  only daysLeft ≥ 0 from reminders (overdue come from dash.overdue). i18n home.daysOver / daysLeftShort / lastDate / seeAllShort /
  reminderOverdue / reminderUpcoming / moreRemindersSeeAll.
- Home v3 = Material Design 3 (owner, samples v2 + v3 approved after a UI UX Pro Max + M3 audit; चरण 0 + 1 of the M3 plan): design rules in
  `docs/DESIGN.md`, tokens `src/lib/designTokens.ts` (pure; tests scripts/test_design_tokens.ts check every pair ≥ 4.5:1): M3 ROLES
  (primaryContainer, surfaceContainer, outlineVariant, error / warning containers, successText #15803D, warningText), ONE colour per module
  MODULE_COLORS (fir #7C3AED, court #1D4ED8, pp #2D52B8, gd #A14A07, nk #C81E1E, halka #0F766E, report #15803D; dark lighter) + moduleTint (8 %),
  TYPE roles (headline 22 / title 16 / itemTitle 14 / body 14 / bodySmall 13 / label 12 / stat 22), MIN_TOUCH 48 + touchSlop, SHAPE 8/12/16,
  contrastRatio. Home order (phone): hero (primaryContainer, greeting = headline, date + थाना on own lines with lucide CalendarDays / MapPin — no
  📅 📍 emoji) → "नया काम शुरू करें" 3×2 grid in one surfaceContainer region (QuickAction 48dp module tiles; was a sideways row hiding 2) →
  ReminderCard → मेरा काम → और काम → कार्य जारी रखें (3 rows, "सब देखें" / "कम दिखाएँ" opens up to 6). Tablet: left grid + मेरा काम, right
  ReminderCard + और काम + कार्य जारी रखें. `HomeTitle` (title role, accessibilityRole header, text-button action) replaced the small grey
  emoji / icon SectionHeaders on home. No shadows / gradients on home. ReminderCard v3: errorContainer card "समय निकला · n" (only overdue, 3 rows,
  "सब देखें" → सूचनाएँ) + a plain list of today / next-14-days papers (amber "आज" / blue "n दिन बाकी", 3 rows, "+n और" → सूचनाएँ). ProductivityCard
  v3: title + M3 segmented हफ़्ता / ✓ महीना (40dp, hitSlop to 48), one list surface, "… · कुल लंबित n" inline (was an amber pill), strip on
  primaryContainer. SummaryBento v3: one surface split in 3 (count in module colour) — the gradient tiles are gone. Every home touchable has
  accessibilityRole + label. i18n home.seeAll / startNew / showLess, home.prod.weekShort / monthShort. Other screens move in चरण 2–4.
- M3 चरण 2 — header + list cards (owner, sample approved): AppHeader (every screen) 64 dp tall (was 56), title 20 (was 17), subtitle 13
  (was 11). मुकदमा / न्यायालय / प्रार्थना पत्र list cards = ONE M3 design: NO left module tile (owner removed the "मु" / "न्या" / "प्रा" tiles after चरण 3),
  kicker in module colour (FIR क्र. / कागज़ प्रकार · sub type / PP type) over the name (16 / 600), status chip radius 8 from ROLES (warning = लंबित /
  विचाराधीन, error = समय निकला, primaryContainer + "✓ " = निस्तारित / समाप्त), ⋮, meta 13–14, thin divider, date strip 13. मुकदमा card: the
  संपादित / हटाएँ / AI से पूछें row moved into the ⋮ menu (CardActionMenu `extra` row "AI से पूछें"; संपादित opens details as before), केस डायरी
  लंबित chip = warning / error container. Selection, office border, filters unchanged.
- M3 चरण 3 — module lists (owner, sample approved; NO module tiles on any list card / row): GD card = kicker type (+ "रपट n") in MODULE_COLORS.gd over
  "dd/mm/yyyy, hh:mm" (preparation_date + created_at time — the date shows ONCE), वापसी chip (warning "⏳ वापसी बाकी" / primaryContainer "✓ वापसी
  hh:mm"), ⋮ = CardActionMenu देखें / संपादित / कॉपी बनाएँ / साझा करें / हटाएँ (`extra` now takes an array; the 4 footer buttons are gone), preview 2
  lines, footer TA/DA chip + "✎ बाद में बदला: …" (only when updated on another day than created) + ⭐ (48 dp). निरोधात्मक card = bg-card border 1
  (the red / green 2px line + tint are gone; chosen = red ring + tint), kicker type (nk colour) over "ग्राम …" 16 / 600, chip "चलानी लंबित" (warning) /
  "✓ चलानी प्रेषित" (primaryContainer, follows the tick at once), "“dispute”" 14 + "धारा …" 13, footer date · "चेकलिस्ट n/3 ▾" + small 3-part bar
  (hidden at 3/3), tick rows open below (40 dp). हल्का GP list = `GPRow` rows on ONE surface (first / last rounded, outlineVariant divider, 60 dp,
  name 16 + tehsil · district 13, ›), headings 16 / 600 (were tiny uppercase). ज्ञानकोष list (`knowledge/list.tsx`): RecordCard rows of one group
  on one surface (`first` / `last`), kicker "<परिपत्र no> · <date>" in the category colour (the 📅 line + 11px chip gone), title 14 / 600, preview
  13 muted, "नया" chip warningContainer 12 at the right; group heads 16 / 600 + "· n"; list header wrapped with 12 dp gap.
- M3 चरण 4 क — detail screens (owner, sample approved; text fix: the hero has 2 EQUAL fact boxes, value one line, + one plain line under them —
  3 boxes made "राजेश कुमार" wrap): shared `components/common/DetailParts.tsx` — `DetailHero` (kicker + StatusChip, title 20, day line, ≤ 2 facts,
  `line` "👮 जांचकर्ता: …"), `DetailSection` (16 / 600 + "· n"), `InfoList` (label 13 / value 14 rows, dividers, EMPTY rows hidden), `PersonList`
  ("नाम <सम्बन्ध> पिता" 16, 📞, 📍 full address, extra line), `DetailCard`, `DetailBar` + `BarButton` (48 dp action strip after the ScrollView).
  प्रार्थना पत्र detail: header "प्रार्थना पत्र", hero (type · status · "रामपाल व n अन्य" · day · प्राप्ति / अंतिम तिथि · जांचकर्ता · निस्तारण), आवेदक /
  विपक्षी = PersonList (old rows without सम्बन्ध → "नाम (पिता/पति: X)"), विवरण card, attachments, आख्या / कार्यवाही cards (16 headings), आख्या /
  कार्यवाही button in the bar. न्यायालय detail: ONE renderDetails for every type (the NBW / सम्मन / मृत्यु compact card + the long DetailRow list
  are gone): hero (type · sub type, court / title, वाद सं0 / अपराध सं0 or मु0अ0सं0, अंतिम तिथि), "विवरण" InfoList, persons via cardFromCourtRow;
  report button (NBW / सम्मन / मृत्यु आख्या / अन्य) in the bar (outline once निस्तारित), report card stays; HC / जमानत workflows unchanged. GD detail:
  hero (type · रपट, date-time once, TA/DA / प्रारूप chips), विवरण 15 / 27, बनाई · बदली line, bar संपादित (gd colour) / कॉपी / साझा / 🗑 (was a row under
  the header). मुकदमा विवरण tab (still the edit form): hero on top (मु0अ0सं0 · अपराध, status, सूचना / घटना date, वादी), field labels 13 / 600 (were
  uppercase 12), save button in the bar (fir colour; hidden while the keyboard is up).
- M3 चरण 4 ख — add / edit forms (owner, sample approved with चरण 4): shared `components/common/FormParts.tsx` — `FormSection` (numbered card like
  formats/fill FillSection: circle in MODULE_COLORS.<m>.light, title 16 / 700, outlineVariant border, radius 16), `FormLabel` (13 / 600 foreground),
  `FormSaveBar` (full-width THEME primary "✓ सहेजें" 48 dp under the ScrollView, hidden while the keyboard is up — `useKeyboardUp`). The small save
  button in the header corner is GONE on all five: प्रार्थना पत्र add (1 प्रकार और तिथियाँ · 2 आवेदक · 3 विवरण · 4 विपक्षी, संलग्न कागज़ below),
  मुकदमा add-fir (its 6 old SectionHeader parts = 6 cards; field labels 13 / 600, not uppercase), न्यायालय add (cards numbered at render by `nx()` —
  1 प्रकार (+ HC जमानत / रिट, रिट प्रकार, अन्य दस्तावेज़ का नाम), कोर्ट का विवरण, अभियुक्त / व्यक्ति, अपीलकर्ता, Checklist, FIR विवरण (FirSection `no`), विवरण,
  last "अंतिम तिथि व संलग्न कागज़"; Picker `dialogTitle` when its label is empty), GD add-gd (1 GD की जानकारी · 2 विवरण; also the old save at the page
  end removed — one save), निरोधात्मक add-proceeding (1 कार्यवाही दिनांक · 2 विवरण; .doc ⬇ stays in the header). Picker / date boxes minHeight 48.
  Logic, fields and validation unchanged. Next: हल्का forms (only when the owner asks).
- M3 चरण 5 क — केस डायरी tab cards (owner, design "3" of 4 timeline samples; `(tabs)/case-diary.tsx`): DiaryCard = card with a 4 dp
  MODULE_COLORS.fir left edge (empty diary → light #C4B5FD / dark #5B4A8A), "केस डायरी क्र. 03" 16 / 700, line "पर्चा 03 · dd/mm/yyyy · 10:00–14:30",
  entry names as fir-tint tags (3 + "+n"; the auto SARANSH_LABEL / OPENING_LABEL narratives are not counted), 5 dp bar (THEME primary when the diary
  holds an entry), "📍 स्थान · संशोधित dd/mm"; warning chip "खाली" (fir.caseDiary.emptyChip). The 4-button row (देखें / संपादित / एक्सपोर्ट / हटाएं) →
  ⋮ CardActionMenu (extra "Word (.doc)" = the old export). `DiaryGap` between cards = thin fir line + "▼" (first gap "▼ अगली डायरी नीचे") — order
  unchanged (oldest first, क्र. = position). Header ⬇ / + = app green / fir purple (INDIGO + #059669 gone).
  नई केस डायरी form (owner, form "B"; add-case-diary.tsx): FormSection 1 "तारीख व समय" (fir.addCaseDiary.sectionDateTime; date, first-diary hint,
  start / end HH:MM) + 2 "दौरे के स्थान" (box + fir "+" 48 dp, added places as pills with ✕, dashed quick chips "+ थाना कार्यालय" / "+ घटना स्थल" then
  the places of this मुकदमा's other diaries, newest first, max 6, already added left out); क्र. in the header subtitle; header save → FormSaveBar.
  Save / checks / navigation unchanged.
- M3 चरण 5 ख — डायरी देखें (owner, design B "पर्चा" of 3 samples; `view-case-diary.tsx`): header "केस डायरी क्र. NN" (fir.viewCaseDiary.titleNo) +
  "मु0अ0सं0 …" (firSubtitle); NO FirBasisCard (owner removed it), only ONE paper card `ParchaPaper` = the diary's पर्चा paragraphs from `loadParchaParas(firId, diaryId)` (same
  text as Word / A4: yellow-highlight bold पर्चा line, red bold entry names, blank lines, gap between entries) — the old summary card + per-entry
  timeline cards (KaryvahiEntryCard / NarrativeEntryCard, NAVY #6366F1) are gone; no entries → the old empty note. The 34 dp button row under the
  header → bottom bar of 48 dp buttons जानकारी · प्रविष्टियाँ (filled fir purple) · A4 · Word (barInfo / barEntries; Word only with entries; same handlers).
- M3 चरण 5 ख — प्रविष्टि जोड़ें (owner, design A of 2 samples; `add-case-diary-karyvahi.tsx`): header subtitle "केस डायरी क्र. NN · मु0अ0सं0 …" (diaryNo
  from the FIR's diaries), header save GONE → `FormSaveBar` "✓ प्रविष्टियाँ सहेजें"; date strip ONE line "📅 dd/mm/yyyy · start–end" + "बदलें ›" (48 dp);
  closed entry = card with 4 dp left edge (THEME primary when done, else MODULE_COLORS.fir), number circle in fir tint, kicker कार्यवाही / नैरेटिव,
  name 14 / 600, 2-line preview, ✓ (40 dp, primaryContainer when done) + ✕ on the right (the grey grip strip, which only opened the card, is gone);
  open entry: number circle + "प्रविष्टि n" 16 / 700 + ✕ 40 dp, कार्यवाही / नैरेटिव = segment bar (raised card segment, fir text), FormLabel labels,
  कार्यवाही box 48 dp, part chips fir tint, dashed fir "प्रारूप से भरें" (useFormat), "▴ छोटा करें" (was "सहेजें / छोटा करें"). `useEntryColors()` =
  THEME / ROLES / fir light + dark; INDIGO now = MODULE_COLORS.fir.light. Logic, save, checks unchanged.
- M3 चरण 5 ख — कार्यवाही tab (owner, design A of 2 samples; `(tabs)/karyvahi.tsx`): KaryvahiRowCard = flat card (outlineVariant border, radius 16, no
  shadow, 4 dp priority edge — THEME-green when done), title 15 / 600; status = tonal chip (radius 8): StatusDropdown trigger warningContainer "लंबित ▾" /
  blue "प्रगति में ▾", done = primaryContainer "✓ पूर्ण", open checklist card = warning "⏳ n/6" (the "Done ×n" / "Completed" pills are gone); action
  row 40 dp under a divider: ⓘ जानकारी · 📖 "डायरी में जोड़ें" / tonal "डायरी में ✓" (fir.karyvahi.actionDiaryAdd / actionDiaryQueued) · 🗑 right;
  checklist strip 40 dp radius 10. PrioritySection head = plain ring 30 + label 16 / 600 + n/m (no grey strip, 44 dp). Toolbar: progress 13 / 600,
  🔍 44 dp box (open search box 44 dp), filter chips 36 dp radius 8 (chosen primaryContainer + "✓ "). Segment switch got an outlineVariant border.
  Logic / status rules / filters unchanged.
- M3 चरण 5 ख — कार्यवाही विवरण (owner, design A of 2 samples; `karyvahi-detail.tsx`): header subtitle "कार्यवाही विवरण · मु0अ0सं0 …"
  (fir.karyvahiDetail.subtitleFir), 🗑 = HeaderIconBtn (user-added only); hero card = priority kicker (dot + अनिवार्य / सशर्त / अनुशंसित in the tab's
  colours) + chip "✓ पूर्ण" / warning "विचाराधीन", title 20 / 700, "क्या करना है", ≤ 2 fact boxes कितनी बार n बार · अंतिम केस डायरी NN (from
  completed_by_diary_id), n× warning (warningContainer), ⓘ note; साक्ष्य = 3-column grid (measured width) of tiles (caption strip, ✕ delete) + dashed fir
  "+ फ़ोटो" tile → appAlert कैमरा / गैलरी (same two handlers); tap a tile → AppSheet "फ़ोटो का नाम" (caption box + सहेजें); जानकारी = one card per
  knowledge section (15 / 600 + 14 body); निष्पादन इतिहास = one list surface (fir-tint number circle, template chip). NAVY #6366F1 gone (MODULE_COLORS.fir).
- M3 चरण 5 ख — लंबित कार्यवाही (owner, design B of 2 samples; `pending-actions.tsx`): header subtitle "अनिवार्य · मु0अ0सं0 …"
  (fir.pendingActions.subtitleFir); top 3 count boxes समय निकला (errorContainer when > 0) / आने वाले / बिना तारीख; then groups "⚠ समय निकला · n"
  (one surface, red border, red names + "dd/mm/yyyy · n दिन ऊपर" / आज), "📅 आने वाले" ("· n दिन बाकी" up to 14 days), "बिना तारीख"; row = name 15 / 600 +
  "<स्थिति> · ⏳ n/6 · <date>" 13 + बाकी line + ›, 60 dp. Same list / order rules (MANDATORY, not done, overdue first); loader fir colour (NAVY gone).
- M3 चरण 5 ख — कार्यवाही जोड़ें (owner, design B of 2 samples; `add-karyvahi.tsx`): header subtitle "मु0अ0सं0 …" (fir.addKaryvahiSubtitle), info line
  fir.addKaryvahiInfo (a user-added karyvahi gets the column DEFAULT priority 'MANDATORY' → "अनिवार्य" भाग; the sample said अनुशंसित — corrected), ONE card
  (FormLabel नाम * + Input, संक्षिप्त विवरण + DocumentEditor + फर्द जाँचें), header save (#6366F1) → FormSaveBar "✓ सहेजें". Save / checks unchanged.
- M3 चरण 5 ख — सामान्य विवेचना चेकलिस्ट (owner, design A of 2 samples; `add-karyvahi-checklist.tsx`): header subtitle "मु0अ0सं0 …" (fir.addKaryvahiSubtitle),
  header save (#6366F1) → `FormSaveBar` "✓ n कार्यवाही जोड़ें" (fir.karyvahi.addN); search box 44 dp; line "34 कार्य · n जुड़ी · m चुनी" 13 (checklistMeta /
  checklistChosen in fir colour) + "सभी चुनें"; ONE list surface, rows 60 dp: 22 dp tick in MODULE_COLORS.fir (selected row fir tint 8 %), name 15 / 600,
  precaution 13 muted; already-added rows faded with a green tick + primaryContainer chip "✓ जुड़ी" (addedChip). Select / save logic unchanged.
- M3 चरण 6 — रिमाइंडर सूची (owner, design C after 4 samples; `reminders/index.tsx` + `components/reminders/ReminderCard.tsx`): M3 primary tabs right
  under the header (सभी / आज / आगे / पूरे, count badge, 3 dp green indicator; were a grey segment inside the scroll); today summary = surfaceContainer box
  with an svg ring "n/m" + "आज m में से n पूरे" + "अगला …" (the indigo hero, its bar and the "⚠ n छूटे" chip are gone); group heads 14 / 600 green (छूटे
  red + ⚠) "label · n"; each group = ONE surface (red border for छूटे) of ReminderCard ROWS (`last` = no divider): 40 dp round type icon (category tint;
  red tint when missed; green ✓ when done; red dot = high priority), title 15 / 600, note 13, ONE line of radius-8 chips — time (errorContainer missed /
  warningContainer snoozed / blue), repeat, case (fir colour, shrinks with "…"); "आज," left out of today's time; ⋮ top-right (reminders.menu) → the
  same menu as long press. REMOVED from the card (owner): the round check, the right type icon + 🗑, the "+10 मि / +1 घं / कल सुबह" buttons — done /
  snooze / delete stay in ⋮, long press and swipe. Add button = tonal primaryContainer, radius 16. Logic unchanged.
- M3 चरण 6 — रिमाइंडर जोड़ें / बदलें (owner, design B "और विकल्प" सूची; `reminders/add.tsx`): header ✓ GONE → `FormSaveBar` "🔔 रिमाइंडर सहेजें /
  बदलाव सहेजें" (spinner while saving); card 1 = FormLabel "क्या याद दिलाना है *" (reminders.whatToRemind) + 48 dp title box + "नोट" (noteLabel) multiline,
  outlineVariant border / THEME primary 2 dp on focus; card 2 "कब" = 48 dp bordered date / time boxes + quick chips; then "और विकल्प" (moreOptions, 14 / 600
  primary) = ONE list surface of 60 dp rows (32 dp icon tile on secondary, label 15 / 600, current value 14 successText, ›): दोहराएँ (weekly → "साप्ताहिक ·
  सो, बु"), पहले भी बताएँ, पूरा होने तक, प्रकार, प्राथमिकता, केस (FIR) (opens FirPickerModal directly, ✕ clears), ध्वनि — each other row opens ONE AppSheet
  with its chips (+ day circles / nag hint / "टेस्ट करें"), footer "ठीक है". Chips M3 (36 dp, radius 8, chosen primaryContainer + "✓ ", colour chips own
  tint); error box = errorContainer; delete (edit) stays at the end. Logic / save / validation unchanged.
- M3 बैच 1 (owner chose 1A 2B 3A + new name in ONE message): रिमाइंडर जाँच (`reminders/health.tsx`, 1A) = status box on top (errorContainer
  "n दिक्कत मिली" when notifications are off / reminders missing from the phone, else primaryContainer "सब ठीक है"; line = scheduled count or
  "सूचनाएँ बंद हैं"; THEME primary "⟳ अभी ठीक करें" inside), then "फ़ोन की सेटिंग" = ONE list surface of 64 dp rows (40 dp round icon tile, title 15 /
  600, line 13, small outlined "खोलें" / "अनुमति दें"), tonal "▶ अभी टेस्ट करें" + hTestDesc at the end (i18n reminders.hAllOk / hProblems / hPhoneSettings /
  hOk). सूचनाएँ (2B): NoticeItem = flat card (outlineVariant, radius 16, NO shadow) with a 4 dp left edge — red over / amber warn / outline info —,
  32 dp icon tile on secondary (module-colour icon), title 15 / 600, body 13, 5 dp progress, action chip primaryContainer radius 8; filter row =
  M3 chips 36 dp radius 8 ("✓ सभी 7", Pill gone). "हाल के कार्य" RENAMED "मेरी रिपोर्टें" (header, drawer.navRecent "My reports", tablet menu,
  person-suggest source chip, delete dialog; route stays recent-tasks) + 3A: M3 tabs आज / इस हफ़्ते / सभी with count badges under the header (all
  records loaded once, tabs filter by rangeStart), 44 dp search, day group heads 14 / 600 primary "· n", ONE list surface per day: kicker in
  MODULE_COLORS (module · time · संपादित; draft "अधूरा" warningText), title 15 / 600, पहचान 13 (2 lines), ⋮ 44 dp (and long press) → appAlert menu
  👁 खोलें / 📄 Word / 🗑 हटाएँ (draft ✎ आगे भरें / 🗑); draft row keeps a tonal warning "✎ आगे भरें". The old button row is gone. Logic unchanged.
- M3 बैच 2 — सेटिंग्स (owner chose 1B 2A 3A 4B): सेटिंग्स मुख्य (`settings/index.tsx`, 1B) = ProfileCard on primaryContainer (name / drawer.officerDefault,
  "थाना X · जनपद Y" or drawer.fillProfile → workspace-setup; the प्रोफ़ाइल row left the खाता group, still found by search) → 3 QuickTiles भाषा / थीम
  (settings.tileSystem) / ऐप लॉक (on = primaryContainer) opening their screens (replaced the 3-part summary strip) → KaryalayCard (60 dp row, outlineVariant
  border, successText when joined) → groups: head 14 / 600 THEME primary (was tiny uppercase), ONE surface of 60 dp rows (40 dp round tint icon, title 15 / 600,
  desc 13, ›). सूचनाएँ सेटिंग (`settings/notifications.tsx`, 2A) = the 9 switches in 4 groups सामान्य / न्यायालय व प्रार्थना पत्र / मुकदमा / निरोधात्मक
  (settings.notifications.group*), desc 2 lines, warning chip "सुबह 9 बजे" (nineAm: case diary gap, scene gap, PM बयान, चलानी), switch THEME primary
  (was amber), note on secondary. दिखावट (`appearance.tsx`, 3A) = 3 tiles in one line with a `MiniPhone` picture (system = half light / half dark),
  chosen = 2 dp primary border + "✓ ", chosen desc under them; "आगामी" = one faded list with "शीघ्र" chips. भाषा (`language.tsx`, 4B) = one list,
  हिन्दी first, 40 dp "अ" / "A" tile, radio right, chosen row primaryContainer. Logic (theme set, language switch + back) unchanged.
- M3 बैच 3 — सेटिंग्स (owner chose 1A 2B 3A 4A): shared `components/settings/SettingParts.tsx` (useSettingColors, GroupHead 14 / 600 primary,
  ListSurface, IconTile 40 dp round tint, ToggleRow = switch in THEME primary, ValueRow = green value + ›, `dim` = faded + not touchable, `below` slot,
  NoteBox plain / warning). सुरक्षा (`security.tsx`, 1A): status box on top (primaryContainer "ऐप लॉक चालू" + "पिन + फिंगरप्रिंट · 5 मिनट बाद लॉक" /
  secondary "ऐप लॉक बंद है"; settings.security.statusOn / statusOff / pinShort / bioShort / lockAfter / lockNow), groups ऐप लॉक (PIN / बायोमेट्रिक /
  समय dim while off) · गोपनीयता · सुरक्षा जाँच, note; also the missing i18n keys settings.security.immediately / minutes1 / minutes15 / minutes30 (the timeout
  sheet showed raw keys). डेटा और बैकअप (`data-backup.tsx`, 2B): info box (अंतिम बैकअप in successText, never = warningText, photos / PDF line, last message)
  + "बैकअप क्रियाएं" list, rows 72 dp with a small filled "बनाएँ" / outlined "चुनें" on the right (spinner inside; same handlers + restore dialog).
  खोज (`search-prefs.tsx`, 3A): 2 groups खोजते समय (instant, typo, highlight) / सुझाव और इतिहास (history, suggestions, autocomplete, predictive).
  रिमाइंडर सेटिंग (`settings/reminders.tsx`, 4A): 2 tiles मेरे रिमाइंडर / रिमाइंडर जाँच, then ONE list — `OptionPicker` (same export) is now ONE ValueRow
  (icon + title + green value, sheet 48 dp rows, ✓ primary; was a title row + a blue "value ▾" row), ध्वनि row carries the tonal "ध्वनि टेस्ट करें" button
  (below), privacy = ToggleRow; battery tip = warningContainer box "सेटिंग खोलें ›". Logic unchanged.
- वापसी उ0नि0 कामों का क्रम (owner, design A of 2 samples: "जो कार्यवाही करुँगा वो order wise"; seed_version 28, backup
  docs/format-backups/gd_wapsi_v27_before_work_order.json): both डिब्बे have option {"orderKey": "WorkOrder"} → formats/fill keeps values.WorkOrder =
  the chosen works in TICK order ("doPP,h3,…"; `orderAfterTick` / `orderAfterMove` / `chosenInOrder` in tickGroup.ts, set with `setValuesFrom` from the
  latest state); TickCards follow it, numbered, with ▲ ▼ (32 dp + hitSlop; box tag hidden then). Template: heading parts and body paragraphs wrapped in
  `{{order:WorkOrder}} {{part:h1}}… {{part:doPP}}{{if:doWapsi|…}}… {{/order}}` → templateEngine `_applyOrderTokens` (runs FIRST, so {{seq}} words
  तत्पश्चात / वहाँ से … and the "व …" rule follow the new order; `sortByOrder`: listed first, unlisted after in their own order; no list = old fixed
  order — old drafts, other screens). Tests in test_template_adi.ts + test_tick_group.ts.
- वापसी उ0नि0 170 चालानी h2 (owner's own words; seed_version 29, backup docs/format-backups/gd_wapsi_v28_before_170_heading.json): heading part —
  वापसी off (थाने से ही गिरफ्तार) "तस्करा दाखिला 01 नफर अभियुक्त मय {{h2Kita}} किता चालानी रिपोर्ट अन्तर्गत धारा 170/126/135 बीएनएसएस मय 01 अदद गिरफ्तारी
  मेमो" + " ।" at the END of the heading line (only then); वापसी on (साथ लाये) "दाखिला 01 नफर अभियुक्त अन्तर्गत धारा 170 बीएनएसएस". Opening (वापसी on):
  "…दीगर कार्य सरकार मय 01 नफर अभियुक्त(गण) मय NN किता चालानी रिपोर्ट … मय 01 अदद गिरफ्तारी मेमो{ व NN अदद वाहन} के वापस थाना आया।" — मेमो count =
  number of अभियुक्त cards (h2Names#cnt). Body paragraph unchanged. Test in test_template_adi.ts.
  NOW option B (owner; seed_version 30, backup docs/format-backups/gd_wapsi_v29_before_memo_box.json): own number box `h2Memo` "गिरफ्तारी मेमो (अदद)"
  beside किता (key option row "h2cnt" on h2Kita + h2Memo; min 1, pad2; empty → h2Names#cnt) with key option {"countFrom": "h2Names"} → formats/fill
  setValue makes the box follow the filled card count until the officer types another number (`countFromOf` / `groupCardCount` / `followCount` in
  formatDerived.ts; tests test_format_derived.ts). Later keys' sort_order +1.
- वापसी उ0नि0 थाने पर गिरफ्तारी 170 (owner, 3-box sample approved; seed_version 31, backup docs/format-backups/gd_wapsi_v30_before_thana_170_boxes.json):
  वापसी off + h2 → own paragraph "इस समय उ0नि0 X थाना उपस्थित आकर मय गिरफ्तारशुदा NN नफर अभियुक्त {{h2Names#num}} के जेर निगरानी व हिरासत खुद के मय NN
  किता चालानी रिपोर्ट अन्तर्गत धारा 170/126/135 भा0ना0सु0सं0 मय NN अदद गिरफ्तारी प्रपत्र के दाखिला किये।" + 3 multiline boxes (showIf "h2 & !doWapsi",
  defaults = owner's words, ……… for names / समय / सूचना; empty box → its part left out): h2Jama "जामा तलाशी व चोट", h2Vivran "गिरफ्तारी विवरण" (after
  "विवरण गिरफ्तारी इस प्रकार है - "; default starts "मै उ0नि0 {{OfficerName}}" — filled on open), h2Suchna "गिरफ्तारी की सूचना". The usual "इस समय मुझ …
  द्वारा तस्करा अंकित किया जाता है कि –" is left out when h2 is the only h-work (`{{if:h1,h3,…|…}}`; ticks tokens can't hold {{…}} inside). वापसी on
  keeps the old short h2 paragraph. Test in test_template_adi.ts.
- वापसी उ0नि0 h6 मुकदमे में दाखिला (owner, 3-box sample approved, "01 नफर" both places; seed_version 32, backup
  docs/format-backups/gd_wapsi_v31_before_h6_boxes.json): heading थाने से "तस्करा दाखिला 01 नफर अभियुक्त सम्बन्धित मु0अ0सं0 … धारा … मय NN किता गिरफ्तारी
  मेमो" ("तस्करा" only when h6 is the first heading part) / वापसी "वापसी उ0नि0 व दाखिला 01 नफर अभियुक्त सम्बन्धित मु0अ0सं0 …"; वापसी opening "…दीगर कार्य
  सरकार मय 01 नफर अभियुक्त सम्बन्धित मु0अ0सं0 … मय NN किता गिरफ्तारी मेमो{, अभियुक्त की जामा तलाशी से प्राप्त <h6Mal>} के वापस थाना आया।" (joins h2 / h3 with
  "व"). New keys after h6Names: h6Memo (number, countFrom h6Names, pad2), h6Mal (showIf "h6 & doWapsi", default "……… रुपये चिटबन्दीशुदा थाना {{PoliceStation}}
  जनपद {{District}}"), h6Jama / h6Vivran / h6Suchna (showIf h6, owner's words with ……… for the case facts; empty → left out). थाने से paragraph "इस समय उ0नि0 X
  थाना उपस्थित आकर मय गिरफ्तारशुदा 01 नफर अभियुक्त {{h6Names#num}} सम्बन्धित मु0अ0सं0 … के जेर निगरानी व हिरासत खुद के मय NN किता गिरफ्तारी मेमो के दाखिला
  किये।" + the 3 boxes; वापसी paragraph = the 3 boxes (all empty → the old "…को मय गिरफ्तारी प्रपत्र दाखिल हवालात किया गया।"). The "तस्करा अंकित किया जाता है कि"
  line is left out when only h2 / h6 are ticked; their thana paragraphs are spaced by `{{seq:t|…}}`. Test in test_template_adi.ts.
- वापसी उ0नि0 = ONLY वापसी (owner: "कम्पलीट वापसी ही रखो, तस्करे के लिए अलग से है" — तस्करा अभियुक्त दाखिला gets those changes later; seed_version 33,
  backup docs/format-backups/gd_wapsi_v32_before_wapsi_only.json): the `doWapsi` switch "मैं वापस थाने आया … थाने पर ही तस्करा हो तो हटाएँ" is GONE; every
  `{{if:doWapsi|X}}` → X, every `{{ifnot:doWapsi|…}}` removed (one-off script, balanced braces), so the तस्करा heading / opening line / थाने पर h2 + h6
  paragraphs are gone and h2Jama / h2Vivran / h2Suchna were deleted; "doWapsi" dropped from every showIf (h6Mal → "h6", BoxWork members always shown);
  title "वापसी उ0नि0 (हैडिंग सहित)". Checked: 300 random tick / order sets print exactly what v32 printed with वापसी on. The h2 / h6 entries above that
  talk about "थाने से / वापसी off" describe the old v31 / v32 text.
- वापसी उ0नि0 170 वापसी लाइन + 3 खाने (owner's own GD text, option B "के वापस थाना आया"; seed_version 34, backup
  docs/format-backups/gd_wapsi_v33_before_170_wapsi_boxes.json): h2 ticked → "…दीगर कार्य सरकार मय गिरफ्तारशुदा NN नफर अभियुक्त(गण) {{h2Names#inline}} के जेर
  निगरानी खुद व हिरासत हमराह (no हमराह → स्वयं) के मय NN किता चालानी रिपोर्ट अन्तर्गत धारा 170/126/135 भा0ना0सु0सं0 मय NN अदद गिरफ्तारी प्रपत्र{ व h6 / वाहन} के
  वापस थाना आया।" then RIGHT AFTER it the 3 boxes back (showIf h2, after h2Names): h2Jama "जामा तलाशी व चोट", h2Vivran "गिरफ्तारी विवरण" (after "विवरण गिरफ्तारी
  इस प्रकार है - "; default = owner's PRV story with ……… , starts "मैं उ0नि0 {{OfficerName}} मय हमराह ………"), h2Suchna "प्रक्रिया व गिरफ़्तारी सूचना" — defaults =
  owner's words as sent (अभियुक्तगण); empty box left out, all 3 empty → the old short "शान्ति व्यवस्था भंग …" line. The h2 work paragraph left the ordered body,
  h2 no longer counts for "कार्य विवरण इस प्रकार है –" / तत्पश्चात … (printed only when another work is chosen). The "तस्करा" थाने वाला text the owner saw in a
  sample = अभियुक्त दाखिला format ("दूसरे अधिकारी ने लाकर" + 170), unchanged. Test in test_template_adi.ts.
- वापसी उ0नि0 170 = 6 खाने (owner's own GD text, sample approved 1A 2A 3A; seed_version 35, backup
  docs/format-backups/gd_wapsi_v34_before_170_six_boxes.json): h2 ticked → the old "…मय गिरफ्तारशुदा … के वापस थाना आया।" line and the 3 boxes
  h2Jama / h2Vivran / h2Suchna are GONE; in their place 6 multiline boxes h2R1–h2R6 (showIf h2, after h2Names; labels "1. रवानगी व सूचना", "2. मौके पर
  आना …", "3. गिरफ़्तारी की आवश्यकता …", "4. जामा तलाशी व चोट का विवरण", "5. … हवालात मर्दाना करना", "6. HM को हिदायत …"), each its OWN paragraph. Box 1
  prints after a fixed start "इस समय मैं उ0नि0 X{ मय हमराह Y के} रवानाशुदा रो0आम … जांच पेण्डिंग विवेचना, तलाश वांछित वारण्टी एवं अन्य दीगर कार्य सरकार"
  (box 1 empty → "के वापस थाना आया।"); an empty box is left out; all 6 empty → the old वापसी line + short "शान्ति व्यवस्था भंग …" line. Other works follow
  box 6 with "कार्य विवरण इस प्रकार है –". With h2 ticked the h6 / h3 "मय …" part of the old वापसी line is not printed (their heading + paragraphs are).
  Engine (templateEngine): key option {"marks": {"«अभियुक्तों के नाम»": "{{h2Names#numc}}", "«गिनती»": "{{h2Names#all}}"}} → `_applyValueMarks` (after
  deriveFormatValues) puts the rendered mini template in place of the «…» word in the box text (empty → the mark + one space go; box text is never
  read as a template). New group tokens `#numc` ("1. A पुत्र X … निवासी <addr>, 2. B … तथा 3. C …", one person no "1.") and `#all` (दोनों / तीनों /
  चारों …, one person ''). Test in test_template_adi.ts.
- 170 क्षेत्र भ्रमण / मौके पर = 6 खाने + वापसी GD (owner, samples approved — रवानगी design A; seed_version ek 11, उभय 13; backup
  docs/format-backups/bnss170_kshetra_before_six_boxes_gd.json): boxes Purpose / Matter / Advice / ArrestTime / InformedTo (+ InformedTo2) GONE; हमराह now optional;
  new multiline Kr1–Kr6 = the वापसी उ0नि0 v35 GD boxes (same labels / owner's words; ek: one-side wording in 1 + 2, "चालानी रिपोर्ट" in 6), Kr1–3 required, 4–6
  optional (empty → left out). 170 letter(s) = "सादर अवगत कराना है कि मैं <pad> <name>{ मय हमराह X के} थाना हाजा से रवाना होकर देखभाल क्षेत्र … दीगर कार्य सरकार
  <Kr1>" + Kr2 + Kr3 as own paragraphs (then Remand / संलग्नक as before; 135(3) letters unchanged). New LAST sheet "[[बीच]] वापसी का GD प्रारूप" (like the 126/135
  "चालानी का GD प्रारूप"): owner's line "इस समय मैं उ0नि0 X{ मय हमराह} रवानाशुदा रो0आम <R> से बाद … मय गिरफ्तारशुदा व्यक्ति NN नफर मय 01 (उभय 02) किता चालानी
  170/126/135 BNSS व NN किता गिरफ़्तारी मेमो के थाना हाजा उपस्थित आया। कार्य विवरण व गिरफ़्तारी विवरण इस प्रकार है – मैं उ0नि0 X … रवानाशुदा रो0आम <R> से … <Kr1>"
  then Kr2–Kr6. <R> = dropdown RawangiMode "रपट संख्या व दिनांक" (→ RawangiNo number + RawangiDate date dd.mm.yyyy, side by side, showIf, fromRawangi = open रवानगी GD)
  / "तारीखी इमरोजा". Marks: Kr1 «गाँव» → {{village}}, Kr3 «अभियुक्तों के नाम», Kr4 «गिनती». Engine (templateEngine): `{{A+B#kind}}` joins person groups (cards of A
  then B, blank left out; numbered on, #cnt / #all / #numc / #n together — उभय GD = both पक्ष) and key option {"markSets": {"p2": {…}, "gd": {…}}} →
  values "<Key>__p2" / "<Key>__gd" (that set's marks, default marks for the rest) → उभय: letter 1 {{Kr3}} = प्रथम पक्ष, letter 2 {{Kr3__p2}} = द्वितीय पक्ष, GD
  {{Kr3__gd}} = all. Tests in test_template_adi.ts (old ArrestTime / InformedTo / Matter tests now skip क्षेत्र भ्रमण).
- 170/126/135 थाने पर (owner, samples approved; मुकदमा v12, प्रार्थना पत्र v10, प्रार्थना पत्र उभय v15; backup
  docs/format-backups/bnss170_thane_par_before_taskara_gd.json): like क्षेत्र भ्रमण — ArrestTime / InformedTo / InformLine(2) / Matter / Behaviour /
  OurAction / Facts / ApplicantName gone (मुकदमा keeps Complainant); multiline GdStart "GD शुरुआती" (only GD) + Kr1–Kr6 (Kr1–3 letter + GD, Kr4–6 only GD;
  Kr1 "1. थाने पर उपस्थिति" = "मैं «पद व नाम» थाना हाजा पर मौजूद था। …"; मुकदमा Kr2 / Kr3 / Kr6 = owner's texts; PP Kr2 "2. पूछताछ, विवाद की जानकारी …" =
  "पूछताछ के दौरान पाया कि … थाने पर ही …" — no मौके; Kr4 "थाना हाजा पर ही गिरफ्तारशुदा …"); letter "[[विवरण]] सादर अवगत कराना है कि {{Kr1}} {{Kr2}} {{Kr3}}",
  new last sheet "[[बीच]] तस्करा का GD प्रारूप" + heading line + "[[विवरण सीधा]] {{GdStart}} {{Kr1}} … {{Kr6}}" (one paragraph, no indent). Key option
  {"onePara": true} on GdStart / Kr1–6 → formatDerived `isOneParaKey`: blank lines in the box joined (never a new paragraph). Gendered word
  {{Accused|एक-पुरुष:अभियुक्त|एक-महिला:अभियुक्ता|बहु:अभियुक्तगण}} in marks; new group tokens `#niumr` (नाम पिता निवासी … उम्र करीब N वर्ष), `#ladyhelp`
  ("<cop> की मदद से" / many: "(अभियुक्ता A को <cop> की मदद से, …)"), `#ladyjama` ("<cop> द्वारा" / "(अभियुक्ता A की <cop> द्वारा)"), `#hawalat` (हवालात
  मर्दाना / महिला / मर्दाना व महिला) — marks «महिला अधिकारी» (Kr3, Kr4) and «हवालात» (Kr5); उभय Kr3 letter 1 = प्रथम पक्ष, p2 = द्वितीय, gd = both.
  Card field (person_group key option {"ladyCop": {"label", "placeholder"}}) → PersonGroupInput `cardOptionsOf().lady`: one-line box "👮‍♀️ महिला अधिकारी
  (जिसकी मदद से गिरफ़्तारी)" ONLY on a feminine card (isFeminine), value entry.ladyCop. New mark `[[विवरण सीधा]]` = body paragraph without the first-line
  indent (formatMarkers role bodyFlat → bodyBlock para `flat`; print class doc-flat, Word no firstLine, editor data-fmt "विवरण सीधा" text-indent 0, round
  trip). Tests in test_template_adi.ts / test_format_markers.ts / test_format_derived.ts (old ArrestTime / InformLine / Matter tests skip these 3 now).
- Home bell → `(app)/notifications.tsx` (सूचनाएँ): cards `components/notifications/NoticeItem.tsx` (icon tile, title + time, body, extras: progress / meta / action from the card) built live from `src/lib/noticeCards.ts` (pure; केस डायरी लंबित,
  न्यायालय/प्रार्थना पत्र overdue or due in 3 days, reminders due today/missed; tests `scripts/test_notice_cards.ts`),
  data via `src/lib/db/noticeRepo.ts`; bell badge = `noticeBadgeCount`.
- न्यायालय / प्रार्थना पत्र phone alerts: plan `src/lib/deadlineAlerts.ts` (9 AM, 2/1/0 days before, High Court 5/3/1/0,
  then daily while overdue; text = the सूचनाएँ card at that time; tests `scripts/test_deadline_alerts.ts`),
  scheduler `deadlineAlertService.ts` (`kind: deadline`, data.route; settings notifCourtAlerts / notifDeadlines;
  resync from the repos' writes). Replaced the old English one-time court/petition alerts.
- App-icon badge `src/lib/appBadge.ts` (same count as the bell; scheduled alerts carry the projected count).
  Android `setBadgeCountAsync(0)` clears the whole tray — only called when nothing is showing.
- Search (owner's A B D F I): `src/lib/searchUtils.ts` — `searchNormalize` (NFD, nukta dropped, ँ→ं, Devanagari
  digits, punctuation), `matchesQuery`/`smartMatch` = every word anywhere (any order), `sqlWordFilter` = loose LIKE
  pre-filter (then refine in JS on the same fields), `buildHighlightSegments` per word. Repos (FIR, GD, नि0, न्यायालय,
  प्रार्थना पत्र, knowledge, halka, formats) use it; tests `scripts/test_search_utils.ts`. SearchBar: per-screen recent
  searches (`useRecentSearches`, key = route), instantSearch off → search on keyboard submit. Settings typoTolerance →
  `setSearchOptions` (store), highlightMatches → HighlightText. Home search: module chips, 5 per module + "सब देखें".
  Phase 2 (C E G H): Hinglish — English words (3+ letters) match Hindi by `soundKey` (consonant sound key; no SQL
  filter for them); suggestions while typing + "क्या आपका मतलब …?" (`src/lib/searchSuggest.ts` pure,
  `src/lib/db/searchSuggestRepo.ts` pool per route via `scopeForPath`; SearchBar prop `noResults`; setting
  smartSuggestions); FIR search includes accused + case diary text (`searchFirIdsByLinkedText` for the list),
  न्यायालय reports, प्रार्थना पत्र आख्या + कार्यवाही.
- Search speed (owner): `matchNormalized` builds Hinglish sound keys only for English-letter words (Hindi queries were paying ~400 ms
  for them); knowledge search reads `getKnowledgeListForSearch()` (in-memory copy, re-read only when a cheap signature — row count,
  max updated_at, searched-text length, hidden ids — changes; skipped while SQLite `total_changes()` + `PRAGMA data_version` are unchanged;
  never sort it in place); `warmKnowledgeSearch()` runs on the first focus of the home / ज्ञानकोष search box (NOT at app start — that made the
  phone slow, owner) and only normalises (no sound keys), batches of 10; home `universalSearch` ignores stale results (`searchSeqRef`); indexes
  fir_accused(fir_id), case_diary_karyvahi(diary_id) in `_ensureIndexes`.
- प्रारूप खोज का क्रम (owner: "35(3)" put 9 × 126/135 above the 35(3) formats — "35" matched inside "135"): `src/lib/formatSearchRank.ts`
  (pure; tests `scripts/test_format_search_rank.ts` on the real seed: 35(3), 179, 170, 126, 60(1), 183, 480(2)) — rank 0 = whole query (words in a
  row) in the title, earlier = higher; 1 = every word in the title; 2 = title + tags; 3 = rest; a number word matches only a whole number.
  `sortBySearchRank` in sysFormatRepo searchPublishedFormats + searchPublishedFormatsByTypes + `filterFormatsByQuery` (the PP / NK / न्यायालय
  "प्रारूप चुनें" lists; `keepOrder` = a tie keeps their "this paper first" order; empty query = list unchanged). Which formats are found is unchanged.
- Knowledge search = `src/lib/knowledgeSearchAll.ts` (`searchAllKnowledge`): knowledge entries + BNS/BNSS/BSA sections
  (`searchLaw`, section-like queries first) + फर्द + checklists + BNS संदर्भ rows; used by knowledge index and home.
  Law: `parseBareSectionNumber` ("धारा 103", "u/s 35(3)", १०३); Act screen filter understands it. bns-ref takes ?mode=&q=.
  Act screen (`knowledge/law/[act]/index.tsx`, owner): ONE search box (old "धारा: ___ देखें" jump row removed; own placeholder key
  knowledge.law.actSearchPlaceholder) — a typed section number shows a "<Act> धारा n सीधे खोलें ›" strip and keyboard search / Enter opens it;
  ⚙︎ filter (design C FilterSheet, accent = Act colour): सामग्री सरल व्याख्या / विस्तृत विश्लेषण (explain or owner note) / न्यायिक निर्णय वाली,
  and for BNS संज्ञेय / असंज्ञेय + जमानतीय / अजमानतीय from the BNSS First Schedule (`getAllOffenceClassification`; rules `src/lib/law/lawFilter.ts`:
  any row counts, mixed sections in both, "According as…" in neither; tests `scripts/test_law_filter.ts`). Counts on every chip.
- Format layout marks (पहचान चिह्न): `src/lib/formatMarkers.ts` — line-start `[[पत्र]] [[शीर्षक]] [[सेवा में]] [[विषय]]
  [[पक्ष]] [[महोदय]] [[विवरण]] [[समापन]] [[गवाह]] [[संलग्नक]] (lines "item | signature") [[हस्ताक्षर]] [[बीच]] [[बीच रेखा]] (underlined) [[दाएँ]]
  [[दोनों ओर]] ("left | right") [[सूची]] (lines one per line, left, no indent; bodyBlock kind 'line')`. `[[सूची अंदर]]` = the same lines moved in by the paragraph indent
  (bodyBlock kind 'line' + `indent`; print class doc-line-in, Word indentLeft, editor data-fmt "सूची अंदर" + padding) — used for the names in the
  धारा 130 notices of the six 126/135 formats (owner; seed_version +1: beat/yaksh 22, thanabhraman 24, mukadma 23, ncr 19, prarthna 10;
  backup docs/format-backups/bnss126_before_130_names_indent.json). `[[तालिका]] a | b | c` = bordered table (one row per line, first row bold heading, data cells 60mm tall like the paper form — `(12mm)` before the first row changes it, `# …` = another heading row, a row without `|` spans the width; `parseTableBlock`; blank line ends it; bodyBlock kind 'table'; print/Word/editor round trip). Table extras: `[8/27/65]` after/before `(Nmm)` on the first row = column widths in %, `⏎` inside a cell = line break (print/Word/editor; editor <br> in a cell ↔ ⏎). `[[चित्र]] <name>` = picture (registry `src/lib/formatImages.ts` + generated base64 `formatImagesData.ts` via `scripts/gen_format_images.py`, PNGs in `assets/format-images/`; centred, fits text width × 175mm; Word via ImageRun + `base64ToBytes`; editor `<img data-fmt alt=name>`; dropped from plain text). Pictures: `फोटो-लाश-पुरुष`, `फोटो-लाश-महिला` (owner's drawings; chosen by मृतक/मृतका). A body paragraph right after a
  [[दाएँ]] line gets one blank line gap (प्रतिलिपि). Marked text skips the guessing parser (splitIntoSubLetters / parseIntoDocumentModel
  delegate). `generateReport` strips marks unless `{ keepMarkers: true }` (only formats/fill print + editor pipeline);
  editor HTML keeps them as `data-fmt` → `editorHtmlToMarkedText` in the DocumentEditor print; party lines "प्रथम/द्वितीय पक्ष" alone and "( बनाम- … )" are centred, bold, underlined (`isPartyHeading`); NK save passes the
  marked editor HTML. Done: the 5 `sys-fmt-bnss126-*` formats (seed_version 7; thanabhraman 9; beat + yaksh = 10 with the extra last sheet
  "सिपाही के लिए बीट सूचना"; originals in
  `docs/format-backups/bnss126_before_marks.json`). Owner approves each batch with an A4 preview. Tests
  `scripts/test_format_markers.ts`.
- मजिस्ट्रेट box (owner, sample approved; all 13 BNSS कार्यवाही formats, seed_version +1 each; backup docs/format-backups/bnss_before_magistrate_box.json):
  new required text key `Magistrate` "मजिस्ट्रेट (किसे भेजना है)", default "उप जिला मजिस्ट्रेट", sort_order -2 = the TOP box (तहसील -1 right under it); every
  "उप जिला मजिस्ट्रेट" in the text (सेवा में, धारा 130 notice heading / signature line, "अतः मैं …") → {{Magistrate}}. Test in test_format_derived.ts.
- 126/135 formats "उप जिला मजिस्ट्रेट" (owner; all six, seed_version +1: beat/yaksh 25, thanabhraman 28, mukadma 26, ncr 22, prarthna 13; backup
  docs/format-backups/bnss126_before_up_jila_majistret.json): "उपजिलामजिस्ट्रेट" (4 per format) and "उपजिला मजिस्ट्रेट" → "उप जिला मजिस्ट्रेट". Test in test_format_markers.ts.
- 126/135 formats: "धारा 126/135 बीएनएस में चालानी" → "बीएनएसएस" in all six (owner; seed_version +1: beat/yaksh/mukadma 16, thanabhraman 15, ncr 13, prarthna 3).
  ग्राम line fix (owner; seed_version +1 again: beat/yaksh/mukadma 17, thanabhraman 16, ncr 14, prarthna 4): "के मध्य" is in the format text
  (before every {{Matter}}; "विवाद का कारण" defaults no longer start with "मध्य"), " ।" after every {{Matter}}, "{{secondparty}} के" added,
  "{{FirstParty}} के" (was की), "जांचक्रम में ग्राम {{village}}", village label "गाँव का नाम" + placeholder "जैसे: अघौरा (ग्राम न लिखें)",
  द्वित्तीय → द्वितीय, दिनांकदिनांक, double spaces. templateEngine `tidyRepeats` (end of generateReport, all formats): "ग्राम ग्राम" → "ग्राम",
  "मध्य मध्य" → "मध्य", "का का" → "का", "। ।" / "।।" → "।".
  "धारा धारा" → "धारा" too (owner: FIR धारा box typed as "धारा 115(2)…"); firFill `section` also drops a leading धारा / धाराएं / u/s.
  "अतः" paragraphs (owner; seed_version +1 again: beat/yaksh/mukadma 19, thanabhraman 21 — optional हमराह box `Hamrah` → "मय हमराह <x> के थाना हाजा…" in both letters; its द्वितीय पक्ष letter now binds {{secondparty}}, was "उभय पक्ष"; missing spaces after }} and "मय हमराह........." fixed, mukadma 20 / prarthna 7 "}}का" space, ncr 16): the 126/135 letters' last request
  is its own [[विवरण]] paragraph "अतः श्रीमान जी से निवेदन है कि शान्ति…" (was joined to the previous one, without अतः), and the 135(3) letters'
  "अतः महोदय से निवेदन…" has a blank line before it (a single newline inside [[विवरण]] joins lines into ONE paragraph — use a blank line or a new
  [[विवरण]] for a new indented paragraph). Backup docs/format-backups/bnss126_before_atah_para.json; test in scripts/test_format_markers.ts.
  गवाहान tick (owner, only these 6 formats): checkbox `doGawah` (default "हाँ", one tick for both letters) → "[[गवाह]] {{if:doGawah|गवाहान – …}}{{ifnot:doGawah|\u200b}}" —
  unticked prints a zero-width line so संलग्नक / हस्ताक्षर stay where they were (seed_version +1: beat/yaksh 20, thanabhraman 22, mukadma 21, ncr 17,
  prarthna 8). Backup docs/format-backups/bnss126_before_gawah_tick.json.
  NOW (owner, sample approved): the doGawah tick is GONE → 2 multiline boxes (not required) in its place: Gawah1 "गवाहान — प्रथम पक्ष वाले पत्र में" (default
  "गवाहान – प्रथम पक्ष के विरूद्ध द्वितीय पक्ष के व्यक्ति गवाही देंगे ।") → letter 1 only, Gawah2 (parties swapped) → letter 2 only; "[[गवाह]] {{if:GawahN|{{GawahN}}}}
  {{ifnot:GawahN|\u200b}}" — empty box = zero-width line, संलग्नक / हस्ताक्षर stay put (seed_version +1: beat/yaksh 27, thanabhraman 30, mukadma 28, ncr 24,
  prarthna 15; backup docs/format-backups/bnss126_before_gawah_boxes.json; test in test_format_markers.ts).
  NOW (owner, sample A): "आज दिनांक {{DateOfAction}} को" is GONE from both 126/135 letters ("निवेदन है कि मुझ / मैं …"), the धारा 130 notices print
  "भा0ना0सुं0सं0 दिनांक .......... द्वारा" (filled by hand), the गवाहान line is removed completely (संलग्नक / हस्ताक्षर one line up) and the keys
  DateOfAction / Gawah1 / Gawah2 are deleted (seed_version +1: beat/yaksh 28, thanabhraman 31, mukadma 29, ncr 25, prarthna 16; backup
  docs/format-backups/bnss126_before_no_aaj_dinank_gawah.json; test in test_format_markers.ts). The Gawah1 / Gawah2 and DateOfAction notes above are old.
  NOW 130 नोटिस (owner, A4 samples approved; seed_version +1: beat/yaksh 29, thanabhraman 32, mukadma 30, ncr 26, prarthna 17; backup
  docs/format-backups/bnss126_before_130_flat_spacing_banam.json): no indent anywhere in the notice ([[विवरण]] → [[विवरण सीधा]], names [[सूची अंदर]] →
  [[सूची]] with one zero-width line above + below), one zero-width line above "अतः मैं …", 2 zero-width lines above + below BOTH [[दाएँ]] मजिस्ट्रेट
  lines (sign space), "[[दोनों ओर]] शासन | बनाम | <name> आदि" = NEW 3-part split line (left · centre · right): printLayout doc-split3 (td.mid centred),
  Word 3-column borderless table, editor 3 tds + editorHtmlToMarkedText keeps "a | b | c" (2-part lines unchanged); "प्रषित" → "प्रेषित". The
  "अतः मैं उपजिला मंजिस्ट्रेट" words are as before. Test in test_format_markers.ts.
  NOW bold (owner; 6 × 126/135 + 7 × 170, seed_version +1 each: beat/yaksh 30, thanabhraman 33, mukadma 31, ncr 27, prarthna 18; 170 mukadma 13,
  prv 10, prv-ubhay 13, prarthna 11, prarthna-ubhay 16, kshetra-ek 12, kshetra 14; backup docs/format-backups/bnss126_170_before_sewa_vadi_bold.json): every
  letter's 3 [[सेवा में]] lines are "**…**" and the [[पक्ष]] word "**वादी**-" (126/135) / "**राज्य द्वारा**-" (170) — the rest of that line plain. `**…**` now
  also works in [[सेवा में]] lines (printLayout sewa-label / sewa-line, editor sewa div + <b> → ** back, Word already; the "सेवा मे" label check skips a
  leading **). Test in test_format_markers.ts.
  NOW (owner; 11 formats seed_version +1 again: beat/yaksh 31, thanabhraman 34, mukadma 32, ncr 28, prarthna 19; 170 mukadma 14, prarthna 12,
  prarthna-ubhay 17, kshetra-ek 13, kshetra 15; backup docs/format-backups/bnss126_170_before_bnss_english.json): every "बीएनएसएस" in the 13 चालानी
  formats (text + box defaults) → "BNSS"; 126/135 संलग्नक "3. 135(3) वर्क -01 वर्क" → "3. 135(3) BNSS वर्क -01 वर्क". Other formats (GD वापसी …) keep
  "बीएनएसएस". Test in test_format_markers.ts.
  NOW 130 नोटिस signature (owner, option A; seed_version +1: beat/yaksh 32, thanabhraman 35, mukadma 33, ncr 29, prarthna 20; backup
  docs/format-backups/bnss126_before_130_sign_two_lines.json): both [[दाएँ]] lines are 2 lines "{{Magistrate}}" / "तहसील {{Tehsil}} जनपद {{District}}"
  (comma dropped), both flush right; the notice heading stays one line. Test in test_format_markers.ts.
  NOW party heading (owner, sample approved; seed_version +1: beat/yaksh 33, thanabhraman 36, mukadma 34, ncr 30, prarthna 21; backup
  docs/format-backups/bnss126_before_banam_party_heading.json): the line after [[पक्ष]] in both 126/135 letters is "( बनाम- {{FirstParty}} )" /
  "( बनाम- {{secondparty}} )" (was the bare {{FirstParty}} / {{secondparty}}) — like the 170 उभय letters; isPartyHeading already centres / bolds /
  underlines it (no code change). 135(3) letters / 130 notice unchanged. Test in test_format_markers.ts.
  135(3) letters: 2 zero-width lines at the top of [[हस्ताक्षर]] → the signature sits 2 lines lower (owner; seed_version +1: beat/yaksh 21,
  thanabhraman 23, mukadma 22, ncr 18, prarthna 9). Backup docs/format-backups/bnss126_before_135_sign_gap.json.
- Field hints (owner): `{"hint": "…"}` in a key's dropdown_options → blue text link "ⓘ कैसे भरें?" at the RIGHT END of the field's label line
  (owner, design B — the old chip above the field looked awkward); tap → sheet from the bottom (owner's design B, replaced the floating green box "design C" that covered the next field): grip, ⓘ circle +
  small "कैसे भरें" + the field's name (18px) + ✕, divider, tip 17px (left out when it only repeats the name — `tipRepeatsTitle`), example = chips
  when it is a short list (`exampleChips`: " / " or "," split, 2–6 parts ≤ 24 letters; display only) else a grey box with a blue bar, muted note,
  primary "समझ गया" (parts from `src/lib/hintParts.ts` `splitHint` — first "जैसे:" → example, then first " — " → note; tests
  `scripts/test_hint_parts.ts`); `title` = the label; tap outside / ✕ / back closes. `components/ui/FieldHintLink.tsx` (`HintLink`, `LabelWithHint`); `keyHint` in input.tsx; FormatKeyField passes
  `hint` to every label (Input `labelHint`, dropdown, multi_choice, date, item_group, sentence; checkbox = link at the row end); Person/AccusedGroupInput
  `hint` prop (label + link on their own line, buttons below) from the 4 fill screens; never printed; a dropdown's list goes under "options"). Owner wanted it on every predefined format (58 formats / 982 fields) — done batch by batch with samples. Tool: `python3 scripts/hints/apply_hints.py <batch>`
  (batch modules in scripts/hints/: `wants(f)` + `hint(f, k)`, shared `common.py`; only fields without a hint, seed_version +1). A "sentence" field
  keeps its tip under "tip" (its "hint" is the card prompt; `keyHint(raw, fieldType)`). Done: GD (all 8 formats, 156 fields), फर्द (4 formats, 105 fields), केस डायरी + Narrative (15 formats, 237 fields), न्यायालय + प्रार्थना पत्र (12 formats, 232 fields). बाकी 6 "Any" formats (82 fields) too → ALL predefined format fields now have a hint (new fields: add one). EXCEPT (owner, later) button-choice (dropdown) fields
  whose tip only repeated the buttons ("अपना पद चुनें", "प्रार्थना पत्र कहाँ से आया"…): 71 such hints removed in 48 formats (seed_version +1; backup
  docs/format-backups/dropdown_hints_before_plain_removed.json); dropdown tips that say what the choice changes in print stay. New dropdowns: a
  hint only when it adds something. Every field of the 6 bnss126 + 7 bnss170 formats has one (seed_version +1 each). 170 fixes too: " ।" after every
  {{Matter}} / {{Advice}}; kshetra-ek "{{Accused#inline}} का {{Matter}}" (default no longer starts with "का"); prarthna-ubhay
  "{{Matter}} । इस पर मुझ…" (was ", जिस पर"); Facts label without "(आखिर में । न लगाएँ)"; village placeholder.
  The two धारा 135(3) report letters have no संलग्नक block (owner) — signature moved to [[हस्ताक्षर]]
  (beat/yaksh 15, thanabhraman 14, mukadma 13, ncr 12, prarthna 2). The 170 formats' 135(3) letters never had one.
- Person/accused groups (`templateEngine.generateReport`): ONE person → no "आदि" right after `{{g.1.name}}`
  (`_dropAdiForSingleEntry`, Step 0.5) and address word "निवासी" (not नि0/नि0गण); 2+ people unchanged (numbering 1. 2.,
  नि0गण). `{{Key#list}}` = one person per line (shared address → "नि0गण <addr>" after the last name, else
  "निवासी <addr>" on each; one person also "1." — owner's choice), `{{Key#num}}` = usual prose but one person "1."
  (126/135 bodies). New tokens for the 170 BNSS formats: `#block` (shared address on its own line "निवासीगण …"),
  `#inline`, `#short` (name + father only, before "उपरोक्त"), `#count` (एक/दो/तीन…), `#n|one|many` — used under वादी and in the धारा 130 notices of the five 126/135
  formats (`[[सूची]] {{…#list}}`). Last sheet "चालानी का GD प्रारूप" in all five (beat/yaksh: below the सिपाही
  note on the same sheet; others a new sheet; opening line per format) — seed_version beat/yaksh 13, thanabhraman 12, mukadma/ncr 10. Tests `scripts/test_template_adi.ts`.
- Accused wanted status (judicial custody report): tokens `{{Key#summary}}` (groups नामजद / प्रकाश में आया / वांछित नहीं
  with है/हैं, आया/आये agreement, joined by "तथा"; नामजद = "मुकदमा उपरोक्त में … नामजद है तथा वांछित है", the others start once with
  "अब तक की तमामी विवेचना व साक्ष्य संकलन की कार्यवाही में" — owner's wording), `{{Key#wanted}}`, `{{Key#ifWanted|text}}` (`_applyGroupStatus`, Step -1);
  AccusedGroupInput shows the per-accused "स्थिति" picker only when the format text contains `{{Key#` (unset =
  प्रकाश में आया). Tests `scripts/test_accused_status.ts`. Used by format `sys-fmt-nyayik-abhiraksha`
  "आत्मसमर्पण प्रा0पत्र पर आख्या (न्यायिक अभिरक्षा)" (Nyayalay, seed_version 2).
- 170/126/135 BNSS चालानी (गिरफ्तारी) — 7 formats `sys-fmt-bnss170-{mukadma,prv,prv-ubhay,prarthna,prarthna-ubhay,kshetra-ek,kshetra}`
  (BNSS Karyavahi, seed_version 1; built from the owner's sample letters, words corrected). एकपक्षीय = 170 letter + 135(3);
  उभयपक्षीय = 170 बनाम प्रथम पक्ष, 170 बनाम द्वितीय पक्ष, 135(3) × 2 (same body). Accused list `#block`, body `#inline` then
  `#short` + "उपरोक्त", "( बनाम- … )" centred/bold/underlined, checkbox `Remand` → bold 14 दिवस रिमांड निवेदन in the 170
  letter. Tests in `scripts/test_template_adi.ts`.
  14 दिवस रिमांड = box (owner, sample approved; all 7 formats, seed_version +1 each; backup docs/format-backups/bnss170_before_remand_box_prv_boxes.json):
  `Remand` checkbox → multiline box "14 दिवस रिमांड का निवेदन", default "का 14 दिवस का रिमांड स्वीकृत करने तथा भारी से भारी धनराशि के मुचलके पर पाबन्द करने
  की कृपा करें।" → bold "अतः श्रीमान से निवेदन है कि <पक्ष> उपरोक्त {{Remand}}"; EMPTY = exactly the old unticked जमानत / मुचलका sentence; an old saved
  value "हाँ" (the tick) still prints the old full sentence (`{{if:Remand=हाँ|…}}{{ifnot:Remand=हाँ|{{if:Remand|…}}}}`).
  PRV boxes (owner): उभय — after विवाद: `Behaviour` "क्या करने लगे" (default "पूछताछ के दौरान दोनों पक्ष … आमादा फौजदारी होने लगे।"), `OurAction` "आपने
  क्या किया" (prefix "मुझ {{pad}} द्वारा"; default "उभय पक्षों को काफी समझाया-बुझाया गया, …"), `InformLine` "गिरफ्तारी की सूचना" (whole sentence, default
  "… अभियुक्तगण के परिजनों को दी गयी।"; old `InformedTo` box REMOVED); एकपक्षीय — after Accused: Behaviour (prefix "पूछताछ के दौरान {{Accused#short}}
  उपरोक्त"), OurAction ("उन्हें काफी समझाया-बुझाया गया, परन्तु वे नहीं माने।"), InformedTo kept (अभियुक्त / अभियुक्तगण by count) but moved up. Empty box →
  its sentence left out. Keys renumbered (Tehsil -1 first). Tests in test_template_adi.ts.
  प्रार्थना पत्र उभय wording (owner; seed_version 8, backup docs/format-backups/bnss170_prarthna_ubhay_before_isi_dauran.json): both letters say "इसी दौरान दोनों
  पक्ष एक-दूसरे पर आरोप-प्रत्यारोप लगाते हुए लड़ाई-झगड़ा करने पर आमादा फसाद होने लगे।" (was "इसी समय … थाने में झूठा प्रार्थना पत्र प्रेषित करने का आरोप-प्रत्यारोप …").
  प्रार्थना पत्र उभय "वार्ता" (owner; seed_version 11, backup docs/format-backups/bnss170_prarthna_ubhay_before_varta.json): both letters "… {{Matter}} । मुझ
  {{pad}} द्वारा दोनों पक्षों से वार्ता करते हुए आरोपों की जाँच की जा रही थी। इसी दौरान …" (was "इस पर मुझ … द्वारा उभय पक्षों को समझाया-बुझाया जा रहा था।";
  owner typed "रकते" / "पक्षो" → करते / पक्षों; उपनिरीक्षक stays {{pad}}). Test in test_template_adi.ts.
  प्रार्थना पत्र उभय boxes (owner, sample approved; seed_version 12, backup docs/format-backups/bnss170_ubhay_before_own_party_hirasat_pp_boxes.json): like PRV
  उभय — after Matter: Behaviour "क्या करने लगे" (default "इसी दौरान दोनों पक्ष एक-दूसरे पर आरोप-प्रत्यारोप लगाते हुए लड़ाई-झगड़ा करने पर आमादा फसाद होने लगे।"),
  OurAction "आपने क्या किया" (prefix "मुझ {{pad}} {{OfficerName}} द्वारा", default "उभय पक्षों को पुनः समझाया-बुझाया गया कि प्रकरण की जांच अभी प्रचलित है …"),
  InformLine "गिरफ्तारी की सूचना किसे दी" (whole sentence; old InformedTo box REMOVED); then Remand, ArrestTime … Empty box → sentence left out.
  Own पक्ष only (owner; PRV उभय v10, प्रार्थना पत्र उभय v12, क्षेत्र भ्रमण उभय v10): the "बनाम- प्रथम पक्ष" 170 letter says "…चारा न देख प्रथम पक्ष के
  {{firstpartyDetails#short}} उपरोक्त को समय करीब … बजे हिरासत पुलिस में लिया गया।", the "बनाम- द्वितीय पक्ष" letter only द्वितीय पक्ष (both letters named both
  before). Tests in test_template_adi.ts.
  गिरफ्तारी की सूचना = 2 REQUIRED boxes in the 3 उभय formats (owner; PRV उभय v11, प्रार्थना पत्र उभय v13, क्षेत्र भ्रमण उभय v11; backup
  docs/format-backups/bnss170_ubhay_before_two_inform_boxes.json): InformLine "— प्रथम पक्ष" (letter "बनाम- प्रथम पक्ष" only) + InformLine2 "— द्वितीय पक्ष"
  (letter 2 only), whole sentence, no {{if:}} (can't be left empty); क्षेत्र भ्रमण: InformedTo / InformedTo2 (short "परिजनों" box, "गिरफ्तारी की सूचना
  अभियुक्तगण के … को दी गयी।" around it). Test in test_template_adi.ts.
  हिरासत line (owner; all 7, seed_version +1 each twice, backups docs/format-backups/bnss170_before_hirasat_170_only.json +
  bnss170_before_hirasat_no_dhara.json): "… समय करीब {{ArrestTime}} बजे हिरासत पुलिस में लिया गया।" — NO धारा in that line (was "अन्तर्गत धारा 170/126/135
  BNSS", then briefly "अन्तर्गत धारा 170 BNSS"; 10 places — उभय letters have it twice; mukadma 10, prv 8, prv-ubhay 9, prarthna 8, prarthna-ubhay 10,
  kshetra-ek 9, kshetra 9). Titles / headings keep 170/126/135. Test in test_template_adi.ts.
  "विवाद" box order (owner): PRV उभय + प्रार्थना पत्र उभय had Matter sort_order equal to a party group, so it showed BEFORE द्वितीय पक्ष — now
  sort_order 5 (after secondpartyDetail 4, before Remand 7; seed_version 4 each; backup docs/format-backups/bnss170_ubhay_before_matter_order.json; test in
  test_format_derived.ts). क्षेत्र भ्रमण उभय was already right.
  तहसील first (owner): in all 13 BNSS कार्यवाही formats (6 × 126/135 + 7 × 170) the `Tehsil` box has sort_order -1 → the top box of the form
  (seed_version +1 each; backup docs/format-backups/bnss_tehsil_before_top.json; test in test_format_derived.ts). PP समाधान दिवस unchanged.
- `sys-fmt-samanya-patra` "सामान्य पत्र (किसी को भी)" (type Any): सेवा में = "किसको (पद / कार्यालय)" Addressee (multiline) + own box ToDistrict "जनपद" (default {{District}}; key option {"withDistrict": "ToDistrict"} → formatDerived `addresseeWithDistrict`: each line ends ",", then "जनपद X।", old typed जनपद line dropped; v3 owner, backup samanya_patra_v2_before_district_box.json); v7 (owner): that box is now "पता" (multiline, default "जनपद {{District}}", option {"lines": true}) and Addressee gets {"districtLine": true} → `addresseeWithDistrict(…, wholeLine)` prints the पता lines AS TYPED ("कमिश्नरेट लखनऊ", "पुलिस लाइन्स ⏎ जनपद उन्नाव" — the word जनपद is editable too), one bare word ("रायबरेली", old drafts) still → "जनपद रायबरेली"; backup samanya_patra_v6_before_district_line.json, विषय (multiline since v5, owner; backup samanya_patra_subject_before_multiline.json), मज़मून (blank line = new
  para), closing, optional संलग्नक / दिनांक via `{{if:…}}`, signature right.
- `sys-fmt-vahan-flag` "चोरी वाहन को पोर्टल पर फ्लैग कराने हेतु पत्र (RTO)" (type Any; संलग्नक आर0सी0 + FIR copies).
- `sys-fmt-pp-fir-sanstuti` "प्रार्थना पत्र जांच — मुकदमा पंजीकृत करने की संस्तुति" (type Prarthna Patra).
- Field type "item_group" = rows with format-defined columns (`src/components/ui/ItemGroupInput.tsx`, config in key
  dropdown_options `{"columns":[{key,label,type:text|choice|check,options,default}],"addLabel"}`; validation: one row typed).
  Template tokens `{{each:Key?flag|row|sep}}` ({#}, {col}, {text~col}), `{{count:Key?flag|one|many}}`, `{{any:Key?flag|text}}`
  (`_applyItemTokens`, Step -3); also `{{none:Key?flag|text}}`, `{{sum:Key?flag|col}}` / `{{sum:…|col|00}}` (adds the column's numbers) and
  in an each-row `{?col|yes|no}` (per-row tick → word, e.g. अभियुक्त / अभियुक्ता; applied after the columns, so yes / no may hold {col} / {text~col}; `_closeSingle` keeps nested single braces together). Used by `sys-fmt-rto-dl-rc` "दुर्घटना — DL / RC की प्रमाणित प्रति हेतु पत्र (RTO)" (vehicles:
  भूमिका दुर्घटनाकारक/दुर्घटनाग्रस्त, driver, DL, ticks needDL/needRC → DL letter and/or RC letter; 1 row = owner wording).
- GD `sys-gd-fmt-wapsi` "वापसी उ0नि0 / तस्करा (हैडिंग सहित)" (seed_version 4, owner): heading line + content. doWapsi tick (default on) →
  "वापसी उ0नि0 व …" + the old वापसी body; off → "तस्करा बावत …" + "इस समय मुझ … द्वारा तस्करा अंकित किया जाता है कि –". 9 heading ticks
  h1–h9 (126/135 चालानी, 170/135 + नफर, वाहन, धारा घटोत्तरी/बढ़ोत्तरी, गिरफ्तारशुदा दाखिला, अवमुक्त, प्रकाश में, नामजदगी गलत), each with
  its fields (showIf) and its own content paragraph; heading parts joined by `{{seq:h|…| व }}` (named counter, separate from the body's
  सर्वप्रथम/तत्पश्चात); counts are 01–08 dropdowns (01 = singular); each tick has an optional `hNExtra` box appended to its
  paragraph, with a grey example (`{"placeholder":"जैसे: …"}` in dropdown_options → `keyPlaceholder` in input.tsx; never printed; also on the मु0अ0सं0 / धारा / नाम boxes) (seed_version 8). अग्रिम विवेचना धारा is worked out, not typed: `{{dhara+:h5Sec|h5Dhara|before|after}}` (पूर्व + नई) /
  `{{dhara-:h4Sec|h4Dhara|…}}` (पूर्व − हटाई) via `src/lib/dharaMath.ts` (same Act suffix → one list; unsure → sentence left out). Backup `docs/format-backups/gd_wapsi_v2_before_heading.json`.
  दाखिला वाहन h3 (owner, samples approved; seed_version 16, backup docs/format-backups/gd_wapsi_v15_before_vahan_kinds.json): dropdown `h3Why` मुकदमा /
  लावारिस / सुरक्षार्थ (default मुकदमा) → heading "दाखिला n अदद वाहन सम्बन्धित मु0अ0सं0 … धारा …" / "दाखिला n अदद लावारिस वाहन" / "दाखिला n अदद वाहन सुरक्षार्थ".
  With वापसी ticked the vehicle text REPLACES the usual वापसी opening: "इस समय मैं उ0नि0 X{ मय हमराह Y के} रवानाशुदा रो0आम तारीखी इमरोजा से बाद देखभाल क्षेत्र,
  रोकथाम जुर्म जरायम, चेकिंग संदिग्ध व्यक्ति/वाहन" + मुकदमा " एवं मु0अ0सं0 h3FIR धारा h3Sec से सम्बन्धित {{h3Detail}} को {{h3How}}।" / लावारिस + सुरक्षार्थ
  " के वापस थाना आया। कार्य विवरण इस प्रकार है – {{h3LText}} / {{h3SText}}" (one whole-sentence box each, owner's defaults) + " {{h3Place}} वाहन(ों) के दाखिला के
  सम्बन्ध में हे0मो0 को अवगत कराया गया। विस्तृत विवरण जरिये सीडी प्रेषित किया जाएगा।"; other ticked वापसी works follow as before. तस्करा (वापसी off) = the same
  kind text as the paragraph. Boxes are multiline + oneLine with defaults (h3Detail "दुर्घटनाकारक वाहन 01 अदद स्कार्पियो …", h3How "घटनास्थल से उचित व्यवस्था कर
  थाना हाजा लाया", h3Place "उक्त वाहन को … सन्तरी पहरा की निगरानी में रखा गया।"); no quick chips, no h3Extra (removed). Tests in scripts/test_template_adi.ts.
  धारा box पहचान (owner's bug: मुकदमा चुनने पर धारा नहीं भरी): h3Sec / h6Sec / h7Sec / h8Sec / h9Sec had no default → not seen as धारा boxes, so a picked
  मुकदमा filled the hidden h4Sec. Now default @FIR.section (seed_version 27, backup docs/format-backups/gd_wapsi_v26_before_sec_markers.json); test in
  test_format_derived.ts: every @FIR.fir_number key has an @FIR.section key with the same showIf.
  वाहन गिनती (owner, sample approved; seed_version 24, backup docs/format-backups/gd_wapsi_v23_before_vahan_count_box.json): `h3Count` "कितने अदद वाहन" = number
  box (was 01–08 chips), key options `pad2` (1 → 01) + `min` 1 (templateValidation: "संख्या 1 या उससे ज़्यादा लिखें"); 1 = वाहन, 2+ = वाहनों as before. `h3Place`
  key option `countWords` {from: h3Count, one "उक्त वाहन को", many "उक्त वाहनों को"} → deriveFormatValues prints the plural when the count is 2+ (box text unchanged).
  वाहन टिक → वापसी लाइन (owner, sample approved; seed_version 25, backup docs/format-backups/gd_wapsi_v24_before_may_vahan.json): "…दीगर कार्य सरकार{ मय
  {{h3Count}} अदद वाहन (01) / वाहनों (2+)} के वापस थाना आया।" — only while h3 is ticked; otherwise unchanged.
  डिब्बे + GD नियम (owner, design D + samples approved; seed_version 17, backup docs/format-backups/gd_wapsi_v16_before_boxes.json): the 18 ticks
  are no longer shown one by one — new field_type "tick_group" keys BoxCase "मुकदमा सम्बन्धी वापसी" (h1–h9) + BoxWork "वापसी में किये काम" (doPP…doVistrit,
  showIf doWapsi), options {icon, sub, tag, members:[{key, icon, label, sub, short}]}. `components/formats/TickGroupBox.tsx`: box = icon, title, count circle,
  closed = ALWAYS 2 lines (owner, M3 sample approved — the emoji chips grew the box to 4–5 lines): grey sub, or the chosen short names in green
  "a · b · c" (MAX_NAMES 3) + "+n" pill; count circle + icon tile tonal ROLES.primaryContainer (was solid green); open = rows with switch, "सब हटाएँ" / "✓ हो गया (n)", one box open at a time; `TickCards` "✍️ भरें (n)" =
  one card per chosen work (number, name, tag, fold, ✕ = untick) holding the fields whose showIf names that member. Rules pure `src/lib/tickGroup.ts`
  (tests scripts/test_tick_group.ts). Only formats/fill draws boxes (FormatKeyInput returns null for tick_group; other screens show members as ticks).
  Print (owner): वापसी = "इस समय मैं उ0नि0 X{ मय हमराह Y के} रवानाशुदा रो0आम तारीखी इमरोजा से बाद देखभाल क्षेत्र, रोकथाम जुर्म जरायम, चेकिंग संदिग्ध
  व्यक्ति/वाहन के वापस थाना आया।" + " कार्य विवरण इस प्रकार है –" whenever a work is chosen (1 or many); 1 work → its text on the same line; 2+ → each its
  own paragraph, fixed order h1…h9 then doPP…doVistrit; 2nd on "तत्पश्चात / वहाँ से / तदोपरान्त / पुनः बालाबाला रवाना होकर"; धारा घटोत्तरी / बढ़ोत्तरी /
  अवमुक्त / प्रकाश में / नामजदगी गलत (h4 h5 h7 h8 h9) start "व …" and don't move the words on; the old "सर्वप्रथम", the old non-vehicle opening
  ("रोजनामचा आम … सकुशल वापस थाना उपस्थित आया") and the vehicle "…वाहन एवं मु0अ0सं0 …" opening are gone (vehicle = a work paragraph like the rest).
  तस्करा (doWapsi off) unchanged, works not printed. Engine: `{{ticks:a,b,…|zero|one|many}}` (count of ticked keys, plain texts) and
  `{{seq:name!|first|other}}` (counts for first-or-not, does not advance the word list).
  दाखिला चालानी 126/135 ← निरोधात्मक (owner, samples approved; seed_version 18 → 19, backups docs/format-backups/gd_wapsi_v17_before_nk_fetch.json,
  gd_wapsi_v18_before_nk_into_box.json): field_type "nk_chalani" key `h1Nk` (first in the h1 card, options {"target": "h1Detail", "countKey": "h1Kita"}) →
  `components/formats/NkChalaniPick.tsx`: red dashed strip "निरोधात्मक से आज की चालानी (n)" (hidden when no 126/135 कार्यवाही in the last 7 days) → AppSheet
  (day chips आज / कल / dd/mm, tick several) → the paragraph is written INTO the "विवरण" box h1Detail (owner: shown there, editable, that is what prints) =
  `nkParagraph` (sentences as ONE paragraph, next ones "तत्पश्चात …", + one "NN किता चालानी रिपोर्ट दाखिल दफ्तर है । एचएम/सीएम को हिदायत … रवाना करे ।" with the
  count box at pick time); h1Nk's own value = JSON {ids, villages, text, before} → green strip "✓ … चालानी भरी — ग्राम … · बदलें · हटाएँ" (हटाएँ = the box's old
  text back). Data nirodhatmakRepo `getNkChalaniForGd(7)` (format_id sys-fmt-bnss126-*, by proceeding_date): the "चालानी का GD प्रारूप" sentence from
  editor_content, else report_text, else regenerated from values_json. Rules pure `src/lib/nkGdFetch.ts` (tests scripts/test_nk_gd_fetch.ts): `gdBodyFromText`
  (text after the sheet heading, marks dropped, cut before "चालानी रिपोर्ट दाखिल दफ्तर है"), `mergeNkBodies`, `nkParagraph`, `nkPickOptions`, `isEvenCount`,
  `pad2`. Print: h1Detail as typed / filled (whole sentence; empty box shows the owner's sentence as a grey placeholder), empty → "शान्ति व्यवस्था बनाये रखने हेतु
  {{h1Kita}} किता चालानी … दाखिल दफ्तर की गयी।". h1Extra removed (one box). `h1Kita` = number box (owner: user sets it, default 02) with key options `even`
  (templateValidation: only 2, 4, 6 … — "चालानी दोनों पक्षों की होती है …") and `pad2` (deriveFormatValues: "4" → "04"). formatDerived stays import-free.
  170/135 (h2) unchanged.
- वापसी उ0नि0 काम की लाइन (owner's own words; seed_version 21, backup docs/format-backups/gd_wapsi_v20_before_kaam_line.json): "…से बाद देखभाल क्षेत्र,
  चेकिंग संदिग्ध व्यक्ति व वाहन, रोकथाम जुर्म जरायम, जाँच पेण्डिंग विवेचना, तलाश वांछित वारण्टी व अन्य दीगर कार्य सरकार के वापस थाना आया।" (was "देखभाल
  क्षेत्र, रोकथाम जुर्म जरायम, चेकिंग संदिग्ध व्यक्ति/वाहन"). Only this format — the 170 / फर्द lines keep their own words.
- धारा घटोत्तरी / बढ़ोत्तरी एक साथ (owner, sample approved; backup docs/format-backups/dhara_change_before_combined.json): वापसी उ0नि0 v22 — h5 (बढ़ोत्तरी)
  merged into h4 "⚖️ धारा घटोत्तरी / बढ़ोत्तरी" (keys h5 / h5FIR / h5Sec / h5Dhara / h5Extra gone, BoxCase 17 members): h4Dhara "घटाई गई धारा (वैकल्पिक)" +
  new h4PlusSec "बढ़ाई गई धारा (वैकल्पिक)" one under the other (owner: long धारा — v23 dropped the side-by-side row; key option `needOne` → templateValidation "घटाई या बढ़ाई गई धारा में से कम से कम एक भरें"),
  new h4Calc field_type "dhara_calc" (`components/formats/DharaCalcStrip.tsx`, display only: green "✓ अपने-आप — अग्रिम विवेचना धारा: …", red when none filled /
  पूर्व धारा empty / removed धारा not in it; options {from, minus, plus, minusIf, plusIf, override}), h4Extra = "आधार लिखें" default "में की गयी तमामी विवेचना बयान
  वादी, बयान गवाहान एवं अन्य संकलित साक्ष्यों से" (empty → "की विवेचना में संकलित साक्ष्यों के आधार पर"). Owner's wording: "अभियोग में धारा X के अंतर्गत अपराध का
  घटित होना नहीं पाया गया{ तथा धारा Y … पाया गया}। अतः विवेचना से धारा X का लोप{ तथा धारा Y की बढ़ोत्तरी} की जाती है / किया जाता है। अभियोग की अग्रिम विवेचना
  अंतर्गत धारा Z में संपादित की जाएगी। तस्करा अंकित किया गया।" — Z = token `{{dhara~:Sec|Minus|Plus|pre|post}}` (dharaMath `dharaChange` = पूर्व − घटी + बढ़ी;
  removed धारा not found / nothing left / no change → sentence left out). Heading "धारा घटोत्तरी{ व बढ़ोत्तरी}" / "धारा बढ़ोत्तरी". तस्करा — विवेचना में परिवर्तन v9:
  BadhReason / GhatReason → one "आधार लिखें" box `Aadhar` (showIf "doGhat || doBadh" — showIf now takes `||` = OR of `&` groups, formatShowIf.ts), DharaCalc
  strip (override NewSections), same wording ("मुकदमा उपरोक्त …"; "अंतर्गत" spelling like वापसी, v10), ending "… संपादित की जाएगी। विवरण विवेचना जरिये सीडी प्रेषित है। तस्करा अंकित किया गया।".
  TickCards draws neighbouring keys with the same `row` side by side. Tests in test_template_adi / test_tick_group (धारा keys now 43).
- आधार के नए शब्द + प्रकाश में / नामजदगी गलत (owner, samples approved; वापसी v26, विवेचना में परिवर्तन v11; backup
  docs/format-backups/gd_wapsi_v25_parivartan_v10_before_aadhar_words.json): every "आधार लिखें" default (h4Extra, h8Extra, h9Extra, Aadhar) = "में विवेचना के
  दौरान की गयी तमामी विवेचनात्मक कार्यवाही, वादी मुकदमा एवं स्वतंत्र गवाहों के बयान तथा संकलित अन्य साक्ष्यों के अवलोकन से". h8Extra / h9Extra = "आधार लिखें"
  (was "और विवरण / कारण — वैकल्पिक"), printed INSIDE the sentence after मु0अ0सं0 / धारा (empty → "की विवेचना से"). प्रकाश में ends " मुकदमा उपरोक्त की अग्रिम
  विवेचना{ अन्तर्गत धारा {{h8Sec}}} बनाम अभियुक्त(गण) {{h8Names#nimo}} के विरुद्ध सम्पादित की जायेगी ।" (owner's words as sent); नामजदगी गलत ends " अतः मुकदमा उपरोक्त से
  अभियुक्त(गण) {{h9Names#shortp}} का नाम पृथक किया जाता है। / के नाम पृथक किये जाते हैं। तस्करा अंकित किया जाता है।". New group tokens (templateEngine _groupPeople):
  `#shortp` = #short but one person without "1."; `#nimo` = "A पुत्र X नि0 <address> मो0 <mobile>" each (one person no "1.", empty parts left out).
  Headings unchanged. Tests in scripts/test_template_adi.ts.
  विवेचना में परिवर्तन v12 (owner, sample approved; backup docs/format-backups/gd_parivartan_v11_before_naam_like_wapsi.json): नाम प्रकाश में / नामजदगी गलत
  like वापसी — NaamAddReason / NaamHataReason REMOVED; `Aadhar` shows for any tick (doGhat || doBadh || doNaamAdd || doNaamHata) and starts the first
  sentence ("मुकदमा उपरोक्त <आधार> …", empty → "की विवेचना से"), later parts "विवेचना से …"; प्रकाश में = "… अभियुक्त(गण) {{NaamAdd#prose}} का नाम प्रकाश में आया है।";
  नामजदगी गलत = "… नामजद {{NaamHata#prose}} की नामजदगी गलत पायी गयी है। अतः मुकदमा उपरोक्त से अभियुक्त(गण) {{NaamHata#shortp}} का नाम पृथक किया जाता है।"; ending
  "अभियोग की अग्रिम विवेचना{ अंतर्गत धारा Z}{ बनाम …} …संपादित की जाएगी।" only with NewSections / doGhat / doBadh / doNaamAdd / FurtherAgainst (owner: not for
  नामजदगी गलत alone); FurtherAgainst empty + doNaamAdd → " बनाम अभियुक्त(गण) {{NaamAdd#nimo}} के विरुद्ध" (no " में"). Built by a one-off script; test in test_template_adi.ts.
  Engine: `{{if:A,B,C|…}}` = ANY of the keys filled / ticked, `{{ifnot:A,B|…}}` = none of them (_applyIfTokens; test in test_template_adi.ts).
- रवानगी रपट नं0 + दिनांक (owner, sample approved; backup docs/format-backups/gd_four_before_rawangi_rapat.json): the 4 GD formats with "रवानाशुदा
  रो0आम तारीखी इमरोजा से बाद" (वापसी उ0नि0 v20, अभियुक्त दाखिला v10, विवेचना में परिवर्तन v8, वापसी व दाखिला वाहन v8) now print "रवानाशुदा रो0आम{ रपट नं0
  {{RawangiNo}}} {{RawangiWord}} से बाद"; new keys right under Hamrah (same showIf): RawangiNo (number, optional) + RawangiDate (date, key option
  {"roja": "RawangiWord"} → deriveFormatValues `rojaWord` (formatDerived.ts): same day as today → "तारीखी इमरोजा", a day before → "तारीखी द्विरोजा"
  (owner's spelling), earlier → "तारीखी dd.mm.yyyy", empty → इमरोजा). Key option {"row": "rawangi"} → formats/fill draws neighbouring keys with the same
  row id side by side (number | 📅 date; row alignItems flex-end → both boxes on one line even when one label wraps — owner, APK 62). {"fromRawangi": "no" | "date"} → formats/fill fills them from the open रवानगी GD (getOpenRawangis: rapatNo /
  date) with a green note "✓ खुली रवानगी GD से भरा — रपट नं0 12, 29/11/2026", else date = today. GD add screen: optional "रपट नं0" box (new column
  gd_entries.rapat_no; every GD type). तस्करा / 170 letters' "तारीखी इमरोजा में …" untouched. Tests in scripts/test_rawangi_alert.ts.
- रवानगी → वापसी अलर्ट (owner, sample approved): rules pure `src/lib/rawangiAlert.ts` (tests scripts/test_rawangi_alert.ts) — a GD of type
  "रवानगी" (type chosen by the officer, as before) is OPEN until a "वापसी" GD is saved after it (one वापसी closes every earlier रवानगी; `closedBy` →
  "✓ वापसी hh:mm"). While open: (1) the next NEW GD may only be a वापसी — add-gd save (and GD list "duplicate") → appAlert "⚠️ रवानगी चल रही है —
  पहले वापसी करें" (रद्द करें / वापसी लिखें); editing old GDs stays free; a new GD opens on type वापसी; deleting / re-typing the रवानगी frees it.
  (2) phone: `src/lib/rawangiAlertService.ts` — one STICKY notification (identifier investsuite-rawangi-open, data.gdId; shown once per रवानगी,
  dismissed when none is open) + reminders (kind 'rawangi', the next 12 / 7 kept scheduled) every 8 hours (क्षेत्र; जनपद न्यायालय counts as क्षेत्र,
  owner) or 24 hours (बाहर = new column gd_entries.rawangi_out; add-gd switch "🌐 बाहर की रवानगी", NULL = guessed by `isOutsideRawangi`: गैर
  प्रान्त / गैर जनपद / गैर राज्य / उच्च न्यायालय). Synced from gdRepo create / update / delete / duplicate (lazy import) + syncAppNotifications;
  taps → GD list. Text = the GD heading (first line) only. (3) in-app: GD list amber strip "🚓 रवानगी जारी · <since>" + "वापसी लिखें ›"
  (add-gd?type=वापसी), card badge "⏳ वापसी बाकी" / "✓ वापसी hh:mm"; सूचनाएँ card kind 'rawangi' (filter "रवानगी", red after the first
  reminder time, counts in the bell).
  Raw HTML fix (owner's screenshot): GD विवरण is editor HTML, so the strip / phone alert / सूचनाएँ card showed "<div>इस समय …" — `rawangiHeading`
  now turns HTML into plain lines first (`plainOf`, pure, no import). Also FIR कार्यवाही tab "केस डायरी की कार्यवाही" cards showed "<div>hhhu</div>" and
  "CD No. 01 · 2026-12-04" → htmlToPlainText(entry.vivran) + isoToDmy(date).
- (older) वापसी उ0नि0 v2 (seed_version 3): pad dropdown, OfficerName universal, optional हमराह via `{{if:}}` (रवानगी रपट नं0 /
  रवानगी समय / वापसी समय removed — owner),
  one checkbox per activity (do*) → its paragraph; order words by `{{seq|सर्वप्रथम|तत्पश्चात…|वहाँ से…|…}}` (`_applySeqTokens`, after if);
  विवेचना paragraph has FIRNo/Sections fields. Old v1 in `docs/format-backups/gd_wapsi_v1.json`.
- GD `sys-gd-fmt-rawangi-mukadma` "रवानगी उ0नि0(मुकदमा)" removed (owner) — dropped from the seed, so the seed manager's orphan clean-up
  soft-deletes it on phones; backup docs/format-backups/gd_rawangi_mukadma_removed.json. "रवानगी उ0नि0(सामान्य)" stays — renamed "रवानगी उ0नि0" (owner, seed_version 3).
- GD `sys-gd-fmt-rawangi-samanya` "रवानगी उ0नि0" v4 (owner; backup docs/format-backups/gd_rawangi_samanya_v3_before_kinds.json): dropdown `Kind`
  (values क्षेत्र / मुकदमा / उच्च न्यायालय / जनपद न्यायालय / गैर प्रान्त / वारंट [label "NBW / सम्मन / मृत्यु आख्या"] / अन्य, default क्षेत्र) → heading line
  + blank line + "इस समय मैं उ0नि0 <name>{ मय हमराह <Hamrah>} …रवाना हुआ।" (pad → उ0नि0 / निरीक्षक in both). मुकदमा: FIRNo / Sections (@FIR);
  उच्च न्यायालय: HCourt लखनऊ खंडपीठ → "मा0 उच्च न्यायालय जनपद लखनऊ" / इलाहाबाद → "…जनपद प्रयागराज"; जनपद न्यायालय: CourtDist (default {{District}});
  गैर प्रान्त: DestState (was `State` — that name is the workspace राज्य key, so the box was hidden and the settings राज्य printed /
  blocked every रवानगी; renamed, seed_version 5, backup gd_rawangi_samanya_v4_before_deststate.json; never name a format key State /
  District / PoliceStation / OfficerName unless it IS that workspace value); optional Purpose before the place for those three; वारंट: WType NBW / सम्मन / मृत्यु आख्या (heading "वारंटी / सम्मन / मृत्यु आख्या
  सम्बन्धित मु0अ0सं0 … धारा …"; ending "की तलाश मे" / "को सम्मन तामील कराने हेतु" / "की मृत्यु के सम्बन्ध में जानकारी कर आख्या हेतु"), WCourt, WCaseNo,
  WFir, WSec, WCard (expand WName / WRel / WFather / WAddr), optional WVs; Purpose "किस काम से" = multiline (owner, seed_version 7, backup gd_rawangi_purpose_before_multiline.json) (शा0 प्रति; empty → WName); अन्य: Other "रवानगी का उद्देश्य लिखें". GD = plain
  text, so no bold heading. Tests `scripts/test_rawangi.ts`.
  क्षेत्र body (owner, seed_version 11, backup gd_rawangi_samanya_v10_before_hamrah_ke.json): "मय हमराह <x> के क्षेत्र देखभाल…" — "के" only with a हमराह.
  मुकदमा body (owner, sample approved; seed_version 12, backup gd_rawangi_samanya_v11_before_goplace.json): "मय हमराह <x> के मु0अ0सं0 …" (comma → "के",
  only with a हमराह); new required text key `GoPlace` "कहाँ रवाना हो रहे" (default क्षेत्र, showIf Kind=मुकदमा, right after धारा) → "…तलाश हेतु {{GoPlace}} में
  रवाना हुआ" (was the fixed "क्षेत्र/ गैर जनपद/ गैर प्रदेश"). Key option `{"quick": [...]}` (any typed format box) → small chips under the box
  (`QuickFillChips` / `quickOptionsOf` in input.tsx; tap puts that word in the box, officer can type more, e.g. "गैर जनपद लखनऊ"); here क्षेत्र / गैर जनपद /
  गैर प्रदेश / क्षेत्र व गैर जनपद. Tests in scripts/test_rawangi.ts.
  "के" + "को" everywhere (owner, sample approved; seed_version 13, backup gd_rawangi_samanya_v12_before_ke_ko_all.json): every kind has
  "{{if:Hamrah| मय हमराह {{Hamrah}} के}}"; उच्च न्यायालय / जनपद न्यायालय / गैर प्रान्त end "… को रवाना हुआ" (अन्य / वारंट keep their own ending);
  HCourt prints "मा0 उच्च न्यायालय खंडपीठ लखनऊ" / "मा0 उच्च न्यायालय इलाहाबाद" (heading + body; was "…जनपद लखनऊ / जनपद प्रयागराज"); Purpose
  quick list (जमानत प्रार्थना पत्र की पैरवी हेतु / शपथ पत्र / आख्या दाखिल करने हेतु / केस डायरी सहित उपस्थित होने हेतु / रिट याचिका की पैरवी हेतु).
  जनपद न्यायालय "किस काम से" (owner, sample approved; seed_version 14, backup gd_rawangi_samanya_v13_before_court_work.json): dropdown `CWork`
  (showIf Kind=जनपद न्यायालय; values रिमाण्ड / आरोप पत्र / 183 बयान / जमानत / गवाही / तामील आख्या / केस डायरी / अन्य, default रिमाण्ड) → its own boxes:
  CFir + CSec (@FIR defaults, separate full-width, CSec = धारा box from 1 line; FormatCaseInput partner = the other box with the SAME showIf,
  else the first — Sections / FIRNo belong to मुकदमा), CAcc person_group (रिमाण्ड / जमानत, "{{CAcc#n|अभियुक्त|अभियुक्तगण}} {{CAcc#prose}}" →
  "उम्र करीब n वर्ष"), CVictim single card (expand CVName… → निवासिनी unless पुत्र), CSaath "पीड़िता के साथ कौन" (default उनके परिजनो, quick
  उनकी माता / पिता / पति / भाई, empty → no "… को हमराह कर"), CVad (गवाही, optional), CTVad + CTPerson (तामील), COther (अन्य). Owner's wording:
  रिमाण्ड "मय हमराह X वास्ते … का रिमाण्ड लेने हेतु मय प्रपत्रो के माननीय न्यायालय रवाना हुए" (no जनपद, option क; हुआ without हमराह), आरोप पत्र
  "…के थाना हाजा से … मूल केस डायरी मय आरोप पत्र दाखिल करने हेतु माननीय न्यायालय <जनपद> रवाना हुए", 183 "मय हमराह X मय मु0अ0सं0 … पीड़िता …
  का अन्तर्गत धारा 183 बीएनएसएस बयान दर्ज कराने हेतु <साथ> को हमराह कर माननीय न्यायालय <जनपद> रवाना हुए", the rest "… मा0 न्यायालय जनपद X को
  रवाना हुआ"; heading unchanged. Purpose now only for उच्च न्यायालय / गैर प्रान्त. Tests in scripts/test_rawangi.ts.
  उच्च न्यायालय "किस काम से" = like जनपद न्यायालय (owner, sample approved; seed_version 17, backup gd_rawangi_samanya_v16_before_hc_work.json): ▾ dropdown
  `HWork` (showIf Kind=उच्च न्यायालय; जमानत / केस डायरी / आख्या / रिट / अन्य, each option with a `sub` line; default जमानत) + HFir / HSec (@FIR, धारा
  box from 1 line) for जमानत / केस डायरी / आख्या, HAcc person_group (जमानत), HWrit + optional HWritFir (रिट), HOther (अन्य). Lines (Claude drafted
  on the जनपद pattern, owner approved): "…{ मय हमराह X के} मु0अ0सं0 … धारा … से सम्बन्धित अभियुक्त … के जमानत प्रार्थना पत्र की पैरवी हेतु / केस डायरी सहित
  उपस्थित होने हेतु / शपथ पत्र / आख्या दाखिल करने हेतु", "रिट याचिका सं0 …{ से सम्बन्धित मु0अ0सं0 …} की पैरवी हेतु", अन्य = typed text; all end
  "<मा0 उच्च न्यायालय खंडपीठ लखनऊ | इलाहाबाद> को रवाना हुआ।". Purpose now only for गैर प्रान्त. 44 धारा keys in the seed now.
  वारंट lines (owner, sample approved; seed_version 16, backup gd_rawangi_samanya_v15_before_warrant_lines.json): शा0 प्रति box `WVs` REMOVED.
  NBW: "…{ मय हमराह X के} थाना हाजा से {{WCourt}} द्वारा निर्गत NBW/Summon वाद सं0 … { अ0सं0 …}{ धारा …} से सम्बन्धित वारंटी <card> की गिरफ्तारी /
  तलाश / निष्पादन हेतु रवाना हुआ।"; सम्मन: heading "सम्मन के तामीला में{ सम्बन्धित मु0अ0सं0 …}", body the same but "द्वारा निर्गत समन" (owner kept "वारंटी"
  + "गिरफ्तारी" here); मृत्यु आख्या: heading "मृत्यु आख्या जाँच" (no मु0अ0सं0), body "…थाना हाजा से {{WCourt}} महोदय द्वारा निर्गत वाद सं0 …{, अ0सं0 …}{, धारा …}
  से सम्बन्धित मृतक <card> की मृत्यु के सम्बन्ध में मृत्यु जांच आख्या तैयार किये जाने हेतु जारी आदेश/निर्देश के अनुपालन में आवश्यक जांच एवं कार्यवाही किये
  जाने हेतु रवाना हुआ।". Spelling from the owner's text fixed: तमिला → तामीला, हाज़ा → हाजा, कि → की. Tests in scripts/test_rawangi.ts.
  QuickFillChips look NOW (owner, sample approved; was layout B = a full-width row per word): small pills on ONE line in a horizontal
  ScrollView (slide sideways), no "＋", the pill equal to the box text = green border + tint + "✓ "; soft fade on the right (react-native-svg at the
  measured row height) while more pills are hidden. A multiline box WITH a quick list starts at 1 line (growProps autoGrowMinLines 1, like धारा).
  वारंट अ0सं0 / धारा optional (owner, option क; seed_version 9, backup gd_rawangi_samanya_v8_before_fir_sec_optional.json): WFir / WSec
  is_required 0 + "(वैकल्पिक)"; empty → left out of the heading ("सम्बन्धित मु0अ0सं0 … धारा …" / "सम्बन्धित धारा …" / nothing) and the body
  ("अ0सं0 …", "धारा …"). न्यायालय का नाम + वाद सं0 stay required. Test in scripts/test_rawangi.ts.
  "न्यायालय से लंबित काग़ज़ चुनें" (owner, sample approved; seed_version 10, backup gd_rawangi_samanya_v9_before_court_pick.json): WType key options
  `courtPick` {NBW / सम्मन → [NBW, Summons], मृत्यु आख्या → [Death_Report, NBW, Summons]} + `courtFill` {WCourt: court, WCaseNo: vad, WFir: fir,
  WSec: sections, WCard: person} → `components/formats/CourtPaperPick.tsx` under the dropdown (FormatKeyField, input.tsx): dashed court-blue strip
  with the count (hidden when 0), sheet with search + type-badge cards, tap fills via the form's onChange, "✓ … भरा · हटाएँ" undo; the paper stays
  लंबित. Rules pure `src/lib/courtPick.ts` (courtPickSpecOf / typesFor / orderPapers / paperFir = अपराध सं0 else fir/year / fillValuesFrom /
  matchPaper; tests scripts/test_court_pick.ts), data nyayalayRepo `getPendingCourtPapersForPick(types)` (pending docs + first person, 2 queries).
  Any format dropdown can use the same two options.
  ⓘ note (owner): assets/format-info/sys-gd-fmt-rawangi-samanya.json = owner's Formatted_Police_Log.docx (37 रवानगी / आमद GD samples: 2 h
  sections, each "(n) …" title → h2, body p as is; masked names [AO] etc. → "………", owner) + one NOTES line in formatInfo.ts.
  तस्करा ⓘ note (owner: "Info button में डालो", NOT new buttons in the format): assets/format-info/sys-gd-fmt-taskara.json = owner's 9 GD chat
  samples as sent (GD times dropped; थाना / जनपद names → "………", owner; 3 h sections पूछताछ / सुपुर्दगी / सुलह समझौता, each sample h2 + p) + one NOTES line. Test in scripts/test_rawangi.ts.
  अभियुक्त दाखिला ⓘ note: assets/format-info/sys-gd-fmt-abhiyukt-dakhila.json = owner's 4 GD samples (3 h sections चालानी / वापसी उ0नि0 व दाखिला /
  थाने पर ही गिरफ्तार; थाना / जनपद names, mobile numbers and the उ0नि0 / प्रभारी निरीक्षक names → "………", owner). Sample numbers (1)… restart in each h
  section in every GD note (like रवानगी; test checks it).
- Format dropdown chips (`FormatKeyDropdownInput`, every format): compact pills (paddingHorizontal 14, paddingVertical 7, radius 999, no minWidth) —
  owner: the old 96px boxes were too big.
  Chips or ▾ menu (owner, option क, sample approved): the chips stay when ALL of them fit on ONE line of the field; else the field is a ▾ menu
  (box with the chosen label, ChevronDown; tap → list right under it, one row per option with a round mark, green tint when chosen, optional
  `sub` line from the option JSON {value,label,sub}; a pick closes it). Measured on the phone: field width (onLayout) vs a hidden one-line
  horizontal ScrollView of bold chips (onContentSizeChange) — so tablets keep more chips. Value / print unchanged; choice only, no typing (owner
  asked; most dropdown values drive {{if:Key=…}} / showIf). `sub` used by रवानगी CWork (seed_version 15).
  Look NOW (owner, design B of 3 samples — the pills looked too big): when all options fit one line they sit in ONE segment bar (radius 10, 1px
  border, padding 3; bar = THEME secondary, dark = background), each option a segment (flexGrow 1, padding 12 × 5, 13.5px), the chosen one a raised
  card-coloured segment with green bold text (elevation 1); else the ▾ menu as before (measured the same way — hidden row with SEG_PAD_X). Shared
  FormatKeyDropdownInput, so every format choice + item_group choice columns. Not changed: person card सम्बन्ध chips, ref chips, sentence cards,
  "हिस्सा चुनें", FilterSheet, quick chips (own code).
- GD `sys-gd-fmt-taskara` "तस्करा — पूछताछ / सुपुर्दगी" (replaced 5 old taskara formats; backup docs/format-backups/taskara_old_removed.json):
  dropdowns Stage (बैठाया / सुपुर्दगी) × Reason (मुकदमा / प्रार्थना पत्र / PRV / अन्य) → `{{if:Key=value|…}}`; fields shown only when
  needed via showIf; सुपुर्दगी: GiveMode one receiver (relation incl. दोस्त/पड़ोसी/गाँव के व्यक्ति) or item_group `Givers` per person.
- GD `sys-gd-fmt-abhiyukt-dakhila` "तस्करा / वापसी — अभियुक्त दाखिला": Mode (दूसरे अधिकारी लाये / मैं वापसी / थाने पर ही)
  × CaseType (मुकदमा / 170 BNSS चालानी) → heading line + opening; standard जामा तलाशी/जरावात/खाना/हवालात/ताला text, optional
  बरामदगी, चोट, हवालात मर्दाना/महिला, हुलिया item_group (`{text~col~after}`), free "विवरण गिरफ्तारी", सूचना की/के by relation;
  `{{Key#cnt}}` = 01/03 नफर.
  v12 (owner): the "किस मामले में" box `CaseType` is GONE — format is only मुकदमा (every {{if:CaseType=मुकदमा|X}} → X, the 170 BNSS चालानी parts
  removed, FIRNo / Sections always shown, ArrestDetail basis slot no showIf / whenHidden); backup docs/format-backups/gd_abhiyukt_dakhila_v11_before_no_casetype.json.
- Field type "sentence" (card + coloured blanks, owner's idea): `src/lib/sentenceField.ts` (pure: config `{hint,cards:[{id,icon,label,text}],
  slots:{name:{label,title,type text|multiline|choice|date,default ("today"),optional,before,after,showIf,whenHidden,remember}},extraLabel}`,
  card text = template text with blanks `<<name>>` — never inside a {{…}} token), value JSON `{card,s,extra}` (old plain text used as is);
  templateEngine Step -4 `_applySentenceFields` (needs keyDefs with dropdown_options); UI `components/ui/SentenceFieldInput.tsx`
  (cards grid → chip row; yellow = to fill, green = filled, blue = choice; sheet with आज/कल and "पिछली बार लिखा" from localStorage);
  fill screens pass `allValues`/`allKeys` to FormatKeyInput for the preview. Used by अभियुक्त दाखिला `ArrestDetail` (8 cards, seed_version 3). No "GD का समय" field in GD formats (owner removed it).
- GD `sys-gd-fmt-vivechana-parivartan` "तस्करा — विवेचना में परिवर्तन (धारा / नाम)": optional वापसी opening (doWapsi, हमराह,
  शस्त्र मालखाना tick) + 4 ticks धारा बढ़ोत्तरी / घटोत्तरी / नाम प्रकाश में / नामजदगी गलत (each opens its fields); heading parts
  joined with "व" by `{{seq||व }}`; अग्रिम विवेचना धारा / बनाम optional.
- GD `sys-gd-fmt-vahan-dakhila` "वापसी व दाखिला वाहन": item_group Vehicles (भूमिका, प्रकार, संख्या, चेचिस, इंजन), `{{cnt:Vehicles?vno|}}`
  = 01/02 अदद, वाहन को/वाहनों को, खड़ा/खड़े कराये गये.
  v9 (owner): the "हमराह के शस्त्र-कारतूस मालखाना में जमा किये" tick `doShastra` and its line REMOVED (backup docs/format-backups/gd_vahan_dakhila_v8_before_no_shastra.json).
  v10 (owner, sample approved; backup docs/format-backups/gd_vahan_dakhila_v9_before_wapsi_h3.json): = the वापसी उ0नि0 🚗 दाखिला वाहन part — keys pad,
  OfficerName, Hamrah, RawangiNo / RawangiDate + copies of the wapsi h3 keys (h3Why मुकदमा / लावारिस / सुरक्षार्थ, h3Count number, h3FIR, h3Sec @FIR.section,
  h3Detail, h3How, h3LText, h3SText, h3Place with countWords; showIf without "h3"); Vehicles item_group / WapsiKaam / From / Lana REMOVED. Text = wapsi's
  heading + opening ("…दीगर कार्य सरकार मय NN अदद वाहन/वाहनों के वापस थाना आया। कार्य विवरण इस प्रकार है – …") + the h3 paragraph. Test in test_template_adi.ts.
- GD `sys-gd-fmt-aaropi-avmukt` "तस्करा — आरोपी अवमुक्त (धारा 480(2) BNSS)": आरोपी list, गिरफ्तारी तिथि/आधार, नये तथ्य, अवकाश tick.
- `sys-fmt-medical-patra` "मेडिकल प्रपत्र / एक्स-रे / सप्लीमेंटरी / DNA हेतु पत्र (अस्पताल)" (type Any): Type dropdown (BHT / एक्स-रे
  [+ CT, देरी ticks] / सप्लीमेंटरी / DNA), Role (मजरूब… → plural मजरूबगण/अभियुक्तगण), item_group Persons (name, addr, age, MLC, CR).
- `sys-fmt-postmortem-33` "पोस्टमार्टम हेतु शव भेजने के कागज़ (RI पत्र, CMO पत्र, फार्म 33, नमूना सील)" (type Any, from the owner's
  फार्म 33 docx): 6 sheets — RI letter, CMO letter, फार्म संख्या-33 cover (RI signs; PM no. blank), फोटो लाश (form 379; picture by
  Gender मृतक/मृतका), नमूना सील (blank space, signature low), पुलिस फार्म 33 = two `[[तालिका]]` tables (5 + 4 columns) on one sheet.
- `sys-fmt-avkash-patra` "अवकाश प्रार्थना पत्र (आरक्षी / मुख्य आरक्षी / उ0नि0)" (type Any, owner's docx): `[[सूची]]` lines with
  blank (zero-width) lines between, संस्तुति table `(14mm)` + `#` heading + full-width note row, CO / थाना प्रभारी signature low; no प्रार्थी block (owner).
  v3 (owner): `Days` "कुल दिवस" is worked out, never typed — key option `{"daysFrom": "FromDate", "daysTo": "ToDate"}` → formatDerived
  `daysBetweenInclusive` (both days counted, "03"; missing / wrong-way dates → '' so "(कुल … दिवस)" is left out) in deriveFormatValues (before the
  dd/mm/yyyy step; a typed value never wins) and a locked box in FormatKeyInput (`FormatKeyDaysBox`, 🔒, "✓ अपने-आप", red line when कब तक < कब से);
  कारण prints bold (`**{{Reason}}**`). Backup docs/format-backups/avkash_patra_v2_before_auto_days.json; tests in test_template_adi / test_format_derived.
- `sys-fmt-vehicle-technical-inspection` "वाहन तकनीकी निरीक्षण रिपोर्ट हेतु आवेदन" v3 (type Prarthna Patra — owner moved it from Nyayalay):
  to प्रतिसार निरीक्षक; item_group Vehicles (role दुर्घटनाकारक/दुर्घटनाग्रस्त/सम्बन्धित, vtype, vno) — 1 vehicle inline, 2+ = "02 वाहनों" + [[सूची]];
  VehiclePlace (खड़ा/खड़े), optional Mobile. Old v2 in `docs/format-backups/vehicle_technical_inspection_v2.json`.
  v7 (owner): last request = "अतः महोदय से निवेदन है कि उपरोक्त वाहन / वाहनों का तकनीकी मुआयना कराने हेतु संबंधित को आदेशित कर तकनीकी निरीक्षण
  रिपोर्ट उपलब्ध कराने की कृपा करें, जिससे मुकदमा उपरोक्त का निस्तारण किया जा सके।" (was "…कष्ट करें।"), signature 3 zero-width lines lower;
  backup docs/format-backups/vehicle_technical_inspection_v6_before_atah.json; test in scripts/test_format_markers.ts.
- `sys-fmt-vehicle-release` "वाहन अवमुक्त कराये जाने हेतु आख्या (दुर्घटनाकारक / दुर्घटनाग्रस्त / बरामदशुदा / सीजशुदा)" v3 (Nyayalay):
  item_group Vehicles (role 5 options, vtype, vno — no chassis/engine, owner), KeptAt, Tech dropdown (हो चुका है / नहीं हुआ है /
  आवश्यकता नहीं; no date), Objection (कोई आपत्ति नहीं / आपत्ति है + ObjReason via showIf); no प्रार्थी line (owner). Old v2 in
  `docs/format-backups/vehicle_release_v2.json`.
- `sys-fmt-victim-age-certificate` "आयु प्रमाण-पत्र हेतु विद्यालय को पत्र (पीड़ित / अभियुक्त / बाल अपचारी / अन्य)" v3 (type Prarthna Patra,
  owner moved it): Role (पीड़ित/अभियुक्त/बाल अपचारी/वादी/गवाह/व्यक्ति) × Gender (लड़का/लड़की → पीड़िता, अभियुक्ता, वादिनी, छात्र/छात्रा),
  Head प्रधानाध्यापक/प्रधानाचार्य, optional age / सत्र / कक्षा (sentence shortens), JJ Act 2015 धारा 94 line. Old v2 in docs/format-backups/.
- Fields that appear only when needed (option values must not contain "/" — it means "or"): `{"showIf":"Key=A/B & doX & !doY"}` in a key's dropdown_options (dropdown list under
  "options"); `src/lib/formatShowIf.ts` (`isKeyVisible`), used by the 3 fill screens + the केस डायरी कार्यवाही panel + validation (hidden = not required).
- प्रार्थना पत्र / न्यायालय (owner, before the कार्यालय app): ONE done state "निस्तारित" — प्रार्थना पत्र 'Finished' (बीट सूचना / NCR take-action)
  now saves 'Nistarit' + disposal_date (one-time UPDATE in database.ts turns old 'Finished' rows into 'Nistarit'); lists / detail / filters / counts show
  only लंबित · निस्तारित; न्यायालय keeps DB 'Finished' but every label is i18n `nyayalay.status.nistarit` (was fir.list.filterFinished "समाप्त").
  पंजीकरण सं0 (registration_number) is never shown (owner): removed from both modules' cards, detail, report, take-action, dialogs, search
  suggestions, dashboard fallbacks, AI context; सूचनाएँ / phone alerts use `ref` (न्यायालय: वाद सं0 / मु0अ0सं0, प्रार्थना पत्र: first आवेदक's name).
  The column still exists (unique key), and formats' NBW_NO / SUMMON_NO keys still read it.
- "संलग्न कागज़" (owner): photos / PDFs on प्रार्थना पत्र + न्यायालय — table `module_attachments` (module 'pp' | 'court', parent_id, uri,
  name, mime, size, source 'self' | 'office', soft delete; database.ts), repo `src/lib/db/attachmentRepo.ts` (list / add / delete /
  `attachmentCounts` / `addPendingAttachments`; parent delete → `deleteAttachmentsOf`), UI `components/common/AttachmentsSection.tsx`
  (3-column grid, "+ फ़ोटो / PDF" tile, sheet कैमरा / गैलरी (multi) / PDF-फ़ाइल, photos quality 0.6, tap = openFile, hold = साझा करें / हटाएँ;
  source 'office' → warning "सिर्फ़ आपके फ़ोन से हटेगा"). On both detail screens and add forms (new paper: files kept as `pending`,
  saved after create; edit: saved at once); list cards show "📎 n".
  List cards न्यायालय + प्रार्थना पत्र = ONE design (owner, card design B): top type badge (accent) · status pill लंबित / समय निकला / निस्तारित (per-theme
  colours) · ⋮; big name (न्यायालय: court_name / document_title; प्रार्थना पत्र: first आवेदक "व n अन्य" via `ppCardPeople()` in prarthnaPatraRepo, else the
  type label); small line (वाद सं0 · मु0अ0सं0 / ग्राम · प्राप्ति dd/mm/yyyy); bottom strip days ("n दिन ऊपर") · 📎 · "अंतिम dd/mm/yyyy"; ⋮ or press-and-hold →
  `components/common/CardActionMenu.tsx` popup देखें / संपादित करें / हटाएँ (like निरोधात्मक; `useCardMenu`, `dmy`). NOW (owner, sample approved): the menu
  opens ONLY from ⋮ — press-and-hold CHOOSES the card (like निरोधात्मक): `components/common/CardSelection.tsx` (`useCardSelection` — tap toggles while
  choosing, back ends it via `handleBack` in the screen's BackHandler; `SelectTick` in the ⋮ place; `SelectionHeader` "n चुने गए" ☑ सभी चुनें / ⬇ Word / 🗑;
  `BatchDeleteDialog` (+ OFFICE_DELETE_WARNING when an office paper is chosen); `runBatchExport`) + `src/lib/batchReportExport.ts` (one .doc, each paper's
  report on a new page: PP = आख्या + कार्यवाही oldest first, न्यायालय = रिपोर्ट; papers without one skipped → toast "n पत्र में आख्या नहीं — छोड़ा गया").
  Chosen card = module blue ring + faint tint. Same status rules as before
  (न्यायालय overdue after the date, प्रार्थना पत्र from the deadline day).
  PP add form (owner): order प्रकार → जांचकर्ता → तिथियाँ → आवेदक → विवरण → विपक्षी → संलग्न कागज़ (bottom); no "प्रार्थना पत्र विवरण" /
  "तिथियां" headings, smaller Section gaps; जांचकर्ता = settings officer_name for a NEW पत्र (editable, not refilled once touched; edit keeps saved).
- प्रार्थना पत्र report screen (`prarthna-patra/[ppId]/report.tsx`): every type except बीट सूचना / NCR (those = take-action) uses the inline flow
  (full petition details, "रिपोर्ट लगाएं", "प्रारूप से जोड़ें") — `REPORT_PETITION_TYPES` now also has थाना प्रार्थना पत्र / RTI / अन्य (owner);
  an old HTML report is turned into plain text for the inline box.
  Owner's clean-up of that screen: title "आख्या संपादित करें / आख्या लगाएँ", "आवेदक n", matter shown as plain text (htmlToPlainText — it is
  rich-editor HTML), dates dd/mm/yyyy (`showDate`), "आख्या की तिथि" = calendar picker (`ReportDateField` → DatePickerModal, stores YYYY-MM-DD),
  "प्रारूप से जोड़ें", placeholder "आख्या यहाँ लिखें…", ONE सहेजें (the header save button removed). आवेदक / विपक्षी rows unchanged (owner).
  आख्या box = `DocumentEditor` (owner): value is editor HTML; "प्रारूप से जोड़ें" adds `markedToEditorHtml(draft.markedText)` (layout kept as data-fmt,
  survives edits), old plain आख्या → `markdownToHtml`, old saved report_marked → its editor HTML; report_marked now saved ''. ".doc" = header
  `HeaderDocButton` at the top right after 🤖 / 🔔 (faded while empty); A4 = the editor's पूर्वावलोकन. Detail card shows htmlToPlainText. No "प्रार्थना पत्र विवरण" card and no "रिपोर्ट लगाएं" step any more (owner) —
  the screen opens straight on तिथि / प्रारूप / editor / सहेजें; header subtitle = "<प्रकार> · <first आवेदक>".
  बीट सूचना / NCR "कार्यवाही करें" (`[ppId]/take-action.tsx`) made alike (owner): no grey context box, subtitle "<type> · <first आवेदक>",
  .doc = header HeaderDocButton (bottom .doc removed), कार्रवाई की तिथि = ReportDateField (calendar, dd/mm/yyyy), no headings above प्रारूप card /
  editor; NCR action type, note and both save buttons unchanged. Shared `components/common/ReportFormParts.tsx` (ReportDateField, HeaderDocButton).
  Format layout in कार्यवाही (owner: 126/135 came in as plain text): fill-format mode=action now also passes `markedText` in ppActionDraftStore and
  take-action inserts `markedToEditorHtml(markedText)` (else `toEditorHtml`), appended after "<p><br></p>" like the आख्या; empty check = htmlToPlainText;
  dirty = differs from the saved कार्यवाही (`baselineRef`) — loading it is no change.
  Detail screen कार्यवाही card = the आख्या card (owner): date dd/mm/yyyy (`dmyDate`), text via htmlToPlainText (paragraphs kept), status pill
  green / amber, ⚡ PP blue, thin divider + `ReportExportButtons size="small"` (A4 प्रीव्यू + .doc of action_content).
  take-action (owner): 🤖 / 🔔 shown (isCopilotRoute no longer excludes 'take-action'); MODULE_COLOR = PP blue #2D52B8 (प्रारूप card, ✓, पूर्ण save; was
  purple); NCR type shown "BNSS कार्यवाही" (`actionTypeLabel`; saved value stays 'BNSS Karyavahi'; detail card too). hi.json: every "कार्रवाई" →
  "कार्यवाही" (UI only — predefined format texts in the seed keep their own wording).
- प्रार्थना पत्र types made alike (owner, sample approved): home रिमाइंडर / समय निकला (dashboardRepo loadDashboardData) list EVERY type (was only बीट सूचना /
  NCR); getDashboardAnalytics counts आज / समय निकला for every type (analytics card shows "आज" too); आख्या screen has two saves — "आख्या सहेजें
  (लंबित रहे)" (saveReport `complete = false` → status Pending, disposal_date NULL) and "✓ सहेजें व निस्तारित करें" (PP blue #2D52B8; back dialog
  = complete); detail "कार्यवाही करें" button blue (was purple); words आख्या लगाएँ / आख्या देखें / संपादित करें / कार्यवाही करें, "विवरण", "शिकायत का विवरण".
- `sys-fmt-pp-janta-darshan-aakhya` "जनता दर्शन / शिकायत प्रकोष्ठ प्रार्थना पत्र — जांच आख्या (14 बिन्दु)" (Prarthna Patra, owner's docx):
  bold header lines via `**…**` in [[सूची]] (supported in list lines too), optional गवाह / Lat / Long, doNoAction tick, बिन्दु ticks
  p1–p11 each opening `pNText` (showIf) → "✓ – विवरण" in the printed list. Owner's file has 11 points under a "14 बिन्दु" heading.
- Field type "multi_choice" = checklist with several ticks (`FormatKeyMultiChoiceInput` in input.tsx; options like a dropdown
  in dropdown_options, {value,label}; value = ticked values in option order joined by ", " — `src/lib/multiChoice.ts`, tests
  `scripts/test_multi_choice.ts`). Used by `Vivad` "विवाद का प्रकार" (the 16 सामान्य कारण of SOP शारीरिक क्षति) in the
  प्रार्थना पत्र जांच formats → bold line "**विवाद का प्रकार – …**" (जनता दर्शन seed_version 2).
- `sys-fmt-bail-notice-aakhya` "स्टेटस रिपोर्ट / बेल नोटिस आख्या (20 बिन्दु)" (Nyayalay, seed_version 6; owner's status_report.pdf replaced the
  19-point बेल नोटिस आख्या — backup docs/format-backups/bail_notice_19_before_status_report_20.json): [[बीच]] स्टेटस रिपोर्ट, सेवा में by dropdown
  `Court` (लखनऊ खंडपीठ → "…खंडपीठ लखनऊ, जनपद लखनऊ।" / उच्च न्यायालय इलाहाबाद → "…इलाहाबाद, जनपद प्रयागराज।" / अन्य → `ToAddr` box), one
  "विषय –" paragraph (बेल नोटिस सं0, AccCard name + AccRel + father + address, बनाम उ0प्र0 राज्य व अन्य, optional दण्ड वाद सं0, मु0अ0सं0/धारा/थाना/जनपद),
  one `[[तालिका]] (6mm) [7/30/63]` table (sub-points joined by ⏎). Owner's rules: every typed / chosen value prints **bold**; an empty box → bold
  **निल** (`{{if:X|**{{X}}**}}{{ifnot:X|**निल**}}`); a line ruled out by another answer → bold **लागू नहीं।**; an unticked group (gDeath, gRecovery,
  gFsl, gDying, gInjury, gPocso, gScst, gWomen, gGang, gNdps) → plain "लागू नहीं।"; नोट (पर्चा 01 से CDTo … कुल वर्क Pages) keeps ".........." when
  blank. Point 11 adds 5–7 (RecVideo धारा 105 BNSS / RecUpload ई-साक्ष्य / RecCD + RecCDNo, each opening the next on हाँ); new point 20 सी0डी0आर0
  (Cdr हाँ/नहीं → CdrParcha). Signature: 4 zero-width lines lower, "विवेचनाधिकारी / उ0नि0", "थाना- …, जनपद- …" on one line. Tests
  `scripts/test_status_report.ts`.
- आवेदक समूह / विपक्षी समूह (owner): field_type stays person_group, key option `{"role": "avedak", "wordKey": "Avedak"}` /
  `{"role": "vipakshi", "wordKey": "VipWord", "kindKey": "VipKind", "nilKey": "noVip"}` → deriveFormatValues writes the word (आवेदक / आवेदिका /
  आवेदकगण from the cards; विपक्षी(गण) or आरोपी(गण) by the officer's VipKind dropdown; nil → singular) — logic in `formatDerived.ts`
  (roleConfigOf / roleWord …), PP helpers `src/lib/ppPeople.ts` (ppCards: PP rows → cards, ग्राम/थाना/जनपद added; tests `scripts/test_pp_people.ts`).
  PersonGroupInput `role` (all 4 fill screens): आवेदक / आवेदिका badge per card, "+ आवेदक / विपक्षी जोड़ें", the `PPPeopleButton` "प्रार्थना पत्र से भरें"
  is NO LONGER rendered (owner removed it; PPPeopleContext in prarthna-patra/fill-format still fills role groups from that PP when the format opens).
  PP add form + detail say "आवेदक" (was वादी: section, card title, + अन्य आवेदक जोड़ें, error); the "वादी के समान (पता … कॉपी करें)" button
  is removed (owner). PP add form: सम्बन्ध chips पुत्र / पुत्री / पत्नी on आवेदक + विपक्षी cards (columns prarthna_patra_complainants/_accused.relation) → लिंग + पिता/पति
  label; आवेदक card badge. First format: जांच आख्या v3 (Avedak dropdown removed, VipKind added, parties lines "**1. {{Avedak}} –** …" /
  "**2. {{VipWord}} –** …"; backup docs/format-backups/pp_jaanch_aakhya_v2_before_role_groups.json). Next: other PP formats batch by batch.
- `sys-fmt-pp-jaanch-aakhya` "प्रार्थना पत्र जांच आख्या (पुलिस अधीक्षक / जिलाधिकारी / क्षेत्राधिकारी / थानाध्यक्ष)" (owner's RL docx files):
  To dropdown → सेवा में lines (Circle / ToOther via showIf), Avedak आवेदक/आवेदिका, doParties tick → bold [[पक्ष]] lines
  "1. आवेदक… 2. विपक्षी…" (noVip → निल), Vivad, Witness, Findings, doNoAction; left [[सूची]] दिनांक / अक्षांश / देशान्तर (each optional)
  above the [[हस्ताक्षर]] (optional मो0नं0). `sys-fmt-pp-samadhan-diwas` "समाधान दिवस प्रार्थना पत्र — जांच आख्या": bold-label
  [[सूची]] header (संदर्भ संख्या optional, तहसील, आवेदक, प्रतिपक्षी/निल, विवाद का कारण, विवाद का प्रकार, जाँचकर्ता, मो0, lat/long) +
  "( जांच का विवरण ) –" paragraph.
- `sys-fmt-notice-35-3-bnss` "धारा 35(3) BNSS — पुलिस द्वारा उपस्थिति के लिये नोटिस (पावती सहित)" (Case Diary, owner's docx; FIRNo/Sections
  default @FIR.*): one justified bold-label header paragraph, notice para (appear date/time bold), 10 शर्तें [[सूची]] (10th = OtherCond or
  "कोई नहीं।"), [[दाएँ]] officer block, पावती, [[दोनों ओर]] signatures; blank optional fields → ".........."; spacing by zero-width
  [[सूची]] lines (3 before the officer block, 1 before पावती, 3 before the last signature line — owner).
  v7 (owner): FirDate / NoticeDate / AppearDate are field_type date with `{"dateFormat": "dd/mm/yyyy"}` — box shows and report prints
  dd/mm/yyyy (`formatDateValue` / `dateParts` / `toIsoDate` in formatDerived.ts, applied in deriveFormatValues; picker still stores YYYY-MM-DD;
  optional ones get a ✕ to clear; tests `scripts/test_format_date.ts`; backup docs/format-backups/notice_35_3_v6_before_date_fields.json).
  v8 (owner): AppearTime default "10:00 बजे" (backup notice_35_3_v7_before_time_default.json).
  v9 (owner): AppearAt default "थाना {{PoliceStation}} जनपद {{District}}" — a typed default may hold workspace keys, filled when the form
  opens by `fillWorkspaceDefault` (globalKeyEngine.ts; a missing setting → empty box) in formats/fill, nyayalay + prarthna-patra fill-format and the
  केस डायरी कार्यवाही panel; tests `scripts/test_workspace_default.ts` (backup notice_35_3_v8_before_appearat_default.json).
  v10 (owner): age + mobile from the AccCard (expand AccAge "age|वर्ष", AccMobile) → "… {{AccFather}} उम्र 35 वर्ष निवासी … मो0न0 …"; the
  separate Mobile box is gone (179 notice v3 the same: NAge / NMobile / NEmail from NoticeCard). Backup notices_35_3_179_before_age_mobile.json.
  v11–12 (owner): AccEmail from the card → "मो0न0 …, ई-मेल …" (either alone too). RoAam box replaced in BOTH notices (179 v5) by RoNo
  ("रो0आम रपट नं0", default @FIR.roaam_no) + RoTime ("रपट का समय", default @FIR.roaam_time, showIf RoNo) → "रपट नं0 22, समय 20:00 बजे";
  empty RoNo → the रो0आम part (35(3)) / whole line (179) is left out. firFill cases roaam_no / roaam_time. Backups notice_35_3_v10_before_email.json,
  notices_35_3_179_before_ro_split.json.
  NOW every date field in every format (also ones made in the app) shows / prints dd/mm/yyyy by default (`DEFAULT_DATE_FORMAT`; a key's
  dateFormat can change it), optional ones have ✕, empty box says "तारीख चुनें (dd/mm/yyyy)" (owner).
  Typed date boxes → calendar (owner, sample approved): 51 text keys that held only a date ("जैसे: 04.05.2025") are now field_type date +
  {"dateFormat": "dd.mm.yyyy"} (placeholder dropped; hints "बिंदु लगाकर" → "कैलेंडर से चुनें") — मेडिकल अवलोकन 21, स्टेटस रिपोर्ट 11, वाहन प्रपत्र 9,
  पंचायतनामा/PM 3, फर्द (60(1), पीड़िता, माल मसरुका, NDPS) 5, 183 बयान 1, अवकाश LastReturn 1 (seed_version +1 each; backup
  docs/format-backups/date_fields_before_calendar.json). Date + time / number boxes (12: घटना / FIR दिनांक व समय, फार्म 33 …) stay text. Empty date box
  says "तारीख चुनें (<its dateFormat>)". Old typed values still read (dateParts). Tests in scripts/test_format_date.ts.
- `sys-fmt-notice-179-bnss` "धारा 179 BNSS — तथ्यों से परिचित व्यक्ति को उपस्थिति हेतु नोटिस" (Case Diary, owner's docx, seed_version 1; right after
  the 35(3) notice, keys copied from it): bold-label [[सूची]] header (कार्यालय = Office default "थानाध्यक्ष थाना {{PoliceStation}} जनपद {{District}}",
  थाना, जनपद, मु0अ0सं0, धारा, FirDate, RoAam, "थाना … दिनांक NoticeDate … जनपद"), centred 179 heading, सेवा मे + NoticeCard (expand NName/NRel/
  NFather/NAddr) + Mobile, VadiCard (VName…) in "उपरोक्त मामला … की शिकायत पर", appear date/time/place bold, [[दाएँ]] विवेचक block (rank + name,
  थाना, जनपद, NoticeDate), नोटः- (BNS 208, छूट). Blank optional → "..........". Spelling fixed from the docx. Tests `scripts/test_notice_179.ts`.
  v2 (owner): note says "60 वर्ष" (BNSS 179), was 65 from the first docx (backup notice_179_v1_before_60.json).
  v4 (owner): the two नोट points numbered "1." / "2." as [[सूची]] lines under **नोटः-** (no indent; backup notice_179_v3_before_note_numbers.json).
- `sys-fmt-notice-suchna-vadi` "नोटिस सूचना वादी / वादिनी / पीड़ित / पीड़िता (उच्च न्यायालय में जमानत / पुनरीक्षण / अपील की नियत तिथि)" (Case Diary,
  owner's PDF, seed_version 1, right after the 179 notice): dropdown `Who` वादी ही पीड़ित / वादी और पीड़ित अलग (opens `PCard`) / सिर्फ़ वादी; words from
  the card relation (पुत्र → वादी / पीड़ित, else वादिनी / पीड़िता) → heading "नोटिस सूचना वादिनी/पीड़िता" / "वादी व पीड़िता" / "वादी", name labels,
  "पति / पिता का नाम" (पत्नी → पति), sign lines ("<वादी> मुकदमा का हस्ताक्षर –" + "<पीड़िता> का हस्ताक्षर –" when different). VCard expand VName / VRel /
  VFather / VMobile / VAddr, VThana / VDistrict default {{PoliceStation}} / {{District}}, FIRNo one box (no separate वर्ष, owner), AccCard + optional
  AccThana / AccDistrict, Court (लखनऊ खंडपीठ / उच्च न्यायालय इलाहाबाद / अन्य → CourtOther; printed twice), CaseType (जमानत प्रार्थना पत्र / क्रिमिनल
  पुनरीक्षण / क्रिमिनल अपील), CaseNo, HearDate (date); blank → ".........."; [[दोनों ओर]] signature rows, officer block flush right (owner).
  New mark `[[बीच रेखा]]` = [[बीच]] + underline (bodyBlock center + `underline`; print class doc-center-u, Word underline, editor data-fmt
  "बीच रेखा" with <b><u>) — used for this heading only; [[बीच]] unchanged. Tests `scripts/test_notice_suchna.ts`.
- "ⓘ प्रारूप की जानकारी" (owner): info note per predefined format — `src/lib/formatInfo.ts` (registry NOTES id → assets/format-info/<id>.json;
  blocks head / box info|warn / h / p / ul / ol / table / qa, "**…**" bold), sheet `components/formats/FormatInfoSheet.tsx` (bottom Modal, docx blue
  design #1F4E79 / #EAF2F8 / yellow #FFF2CC, dark shades, "प्रारूप भरें →" = card onPress), ⓘ button (lucide Info) on FormatCard before 👁 — only
  system formats with a note. First: 179 नोटिस = owner's Dhara_179_BNSS_Info_Note.docx text as is (extracted by script, not retyped).
  New notes: owner's docx → JSON with the same block types + one NOTES line. Test in scripts/test_notice_179.ts.
  35(3) नोटिस too: owner's chat text as is (35(3) / 35(4) / 35(5) / 35(6) headings — the owner's "5.3 / 5.4 / 5.5" serials removed — and
  the "महत्वपूर्ण" warn box; no docx, head = format title only).
- "📋 कॉपी" in GD info notes (owner, sample approved; ONLY GD formats — `infoCopyAllowed` = id starts sys-gd-fmt-, so रवानगी 37 / तस्करा 9 /
  अभियुक्त दाखिला 4 samples; NOT 179 / 35(3) / law notes): InfoBlocksView prop `copySamples` (FormatInfoSheet passes it) → each h2 row gets a small
  pill "📋 कॉपी" (info blue; green "✓ कॉपी हुआ" 2 s + Android toast "कॉपी हुआ — अब GD में चिपकाएँ") copying the text under that h2 up to the next
  h / h2 / head (`sampleTextAfter` in pure `src/lib/infoCopy.ts`: "**" dropped, "………" kept, lists as • / 1.; tests scripts/test_info_copy.ts).
  Works on 🔍 results too (an h2 part keeps its blocks).
  "✍️ ये भरें" (owner, sample approved): with `onUseSample` (FormatCard → FormatInfoSheet → InfoBlocksView) each GD sample shows a green
  "✍️ ये भरें" + a round 📋 (icon only). gd/select-format → `gdFormatBridge.set(text, id)` + back → add-gd puts it into विवरण like a generated
  report (its replace / append choice); प्रारूप list (formats/index) → set + push add-gd?type=`gdTypeForSample` (title starts वापसी / has
  रवानगी / तस्करा, else रवानगी note → रवानगी, others तस्करा). GD विवरण `DocumentEditor blankFill` (only add-gd): `countBlanks` ("………" 2+ … or
  4+ dots) → strip "⚠ n जगह ……… भरनी बाकी" + "भरें ›" above the card (opens the editor on the first blank) and under the full-screen header
  ("अगली ›"); the editor WebView gets `BLANK_FILL_SCRIPT` (infoCopy.ts) on load: a tap inside a blank selects the WHOLE blank (owner: no deleting
  dot by dot — typing replaces it), blanks painted yellow via the CSS Highlight API (saved HTML unchanged; no paint on old WebViews),
  `window.__isBlankNext()` selects the next one. add-gd save with blanks left → appAlert "⚠️ ……… अभी भरा नहीं" वापस भरें / फिर भी सहेजें
  (`blankOkRef`). Script checked in Chromium (tap → "………" selected, typing replaces, next, highlight count).
  Button look NOW (owner's bug: the buttons beside the title squeezed it to 5 lines; samples approved): two EQUAL small pills (30×22, light-blue
  infoBg + cellLine border, blue lucide icon, hitSlop 10) INSIDE the title Text at the end of its last line — ✎ PenLine = GD में भरें (no word), ⧉ Copy =
  कॉपी (green ✓ Check 2 s + toast); no green pill, no ✍️ / 📋 emoji; title Text selectable={false}.
- 🔍 inside long info notes (owner): `src/lib/infoSearch.ts` (pure; tests `scripts/test_info_search.ts`) — `isLongInfo` (text ≥ 8000 chars:
  रवानगी samples, BNSS 35 / 194; not 179 / 35(3)), `filterInfoBlocks` (parts = h / h2 + blocks under them, kept when smartMatch matches;
  an h2 part brings its h section heading; count = parts). UI `components/common/InfoSearch.tsx` (`useInfoSearch`, `InfoSearchBox` with
  "n भाग मिले" / "कुछ नहीं मिला"); InfoBlocksView `highlight` (yellow marks via buildHighlightSegments, context so nested cards follow).
  FormatInfoSheet: 🔍 in the blue bar opens the box; DetailedAnalysisCard (law note): box always at the top "इस विश्लेषण में खोजें…".
  NOW (owner, option ख): FormatInfoSheet shows 🔍 on EVERY format info note (`headerRight={info ? …}` — was `search.long`, so तस्करा 4.1k /
  179 4.9k / 35(3) 1.4k letters had none); isLongInfo (8000) still gates only the law-note card.
  FormatInfoSheet with 🔍 open = FIXED height 90% (owner's bug: it shrank / jumped per letter and collapsed on no match) + empty state
  "\"q\" — इस जानकारी में कुछ नहीं मिला" with a "खोज हटाएँ" button (clears q) in place of the text.
- `sys-fmt-bayan-183-patra` "पीड़िता — 183 BNSS बयान (दर्ज कराने व अवलोकन) तथा CWC सुपुर्दगी पत्र (तीनों एक साथ)" (Case Diary, owner's docx +
  text): ticks doL1/doL2/doL3 (default all on) → up to 3 letters (one sheet each); Law बीएनएसएस/सीआरपीसी → 183/180 or 164/161; Rel पुत्र →
  पीड़ित/निवासी else पीड़िता/निवासिनी; CWC letter: Minor, optional Receiver (one person: माता / पिता / रिश्तेदार + RecvRelation / केयर टेकर)
  → custody paragraph + [[संलग्नक]] (3 items) with the signature; fixed subject "…सर्वोत्तम हित एवं कल्याण… सुपुर्दगी आदेश…" (owner).
  183 बयान v10 (owner; backup docs/format-backups/bayan_183_before_no_medical.json): "… का बयान अन्तर्गत धारा 180 बीएनएसएस में दर्ज किया जा चुका है।" — the
  "मेडिकल परीक्षण व" part and its tick `doMedical` ("मेडिकल परीक्षण भी हो चुका है") REMOVED. Test in test_template_adi.ts.
  183 बयान v12 (owner; backups docs/format-backups/bayan_183_before_first_line_box.json, bayan_183_before_no_first_line.json): the "पीड़िता का यह प्रथम
  बयान है" line is GONE from the format (was tick doFirst, then briefly box FirstLine in v11) — पत्र 1 ends "… अनुमति प्रदान करने की कृपा करें।".
  183 बयान v14 (owner; backups docs/format-backups/bayan_183_before_cwc_report_line.json, bayan_183_before_prarthna_patra_line.json): ALL 3 letters close
  "अतः प्रार्थना-पत्र सादर सेवा में प्रेषित है।" (1, 2 were "रिपोर्ट सादर सेवा में प्रेषित है।", CWC "सादर।"; v13 briefly had it the wrong way round). Test in test_template_adi.ts.
  183 बयान v15 (owner; backup docs/format-backups/bayan_183_before_bold.json): bold in letters 1 + 2 — the whole विषय line, "मु0अ0सं0 … धारा …", the पीड़ित /
  पीड़िता "name … निवासी … उम्र …", "धारा 183 बीएनएसएस में दर्ज कराने हेतु अनुमति" (1) / "धारा 183 बीएनएसएस के अन्तर्गत अंकित बयान का अवलोकन करने की अनुमति" (2).
  CWC letter unchanged. `**…**` now also works in a [[विषय]] line (printLayout subject, editor render + back — Word para() already did). Test in test_format_markers.ts.
- Format type "Fard" (फर्द, owner): FormatType union, every FORMAT_TYPES list, SYS_CATEGORIES, colours (brown #92400E / #FBBF24),
  i18n format.type.fard, moduleLabel → फर्द. NK / प्रार्थना पत्र pickers still load only 'BNSS Karyavahi'.
- 60(1) फर्द v6 (owner, the फर्द steps): one paragraph per step — 1 मौजूदगी, 2 मुखबिर की सूचना, 3 चल देना, 4 स्थान पर आना, 5 पहचान,
  6 पकड़ना, 7 नाम पता, 8 जामा तलाशी, 9 लाइसेन्स तलब, 10 गिरफ्तारी, 11 सूचना, अंत; field labels start with the step number. New keys:
  `JamaTalashi` (item_group, startEmpty: by / who = type 'ref' → Accused names as chips / how = multiline, endWith "।") → "अभियुक्त(ा) X की
  जामा तलाशी Y द्वारा ली गयी तो …", none → the old plain line; `ArrestPahar` (dropdown समय से/सुबह/दिन/शाम/रात, paharFrom ArrestTime;
  hint "अपने आप: रात (समय 21.30 से)") → "… बजे रात में"; रात → "टार्च की रोशनी में" in steps 5 and 6. Engine: `src/lib/formatDerived.ts`
  (`deriveFormatValues` first thing in generateReport; tests `scripts/test_format_derived.ts`). Times are 24-hour. v5 in docs/format-backups/.
- `sys-fmt-fard-60-1-daru` "60(1) आबकारी अधिनियम फर्द बरामदगी व गिरफ्तारी (एक या अधिक अभियुक्त / अभियुक्ता)" v6 (type Fard — was BNSS Karyavahi, owner's docx) —
  **the base pattern for all future फर्द (owner)**: item_group `Accused` (name, rel, father, addr, age, mahila tick, cqty, ctype, litre,
  carry = choice हाथ / पैंट-लोअर-जीन्स की दाहिनी-बायीं जेब / शर्ट / पीछे की जेब / बगल, inform); one man / one woman / many wording via
  `{{count:…|{{any:…?mahila|F}}{{none:…?mahila|M}}|MANY}}`; heading containers `{{each}}` + `{{sum:Accused|litre}}`; per-row
  `{?mahila|अभियुक्ता|अभियुक्त}`; LadyConstable used when any row is महिला; opening "थाना हाजा से रवाना होकर देखभाल क्षेत्र, रोकथाम
  जुर्म जरायम… में मामूर", witness search + आपस में जामा तलाशी lines (owner). Old v3 in `docs/format-backups/fard_60_1_daru_v3.json`.
- `sys-fmt-fard-peedita-baramadgi` "फर्द बरामदगी पीड़िता / पीड़ित (मुकदमा सम्बन्धित — मुखबिर की सूचना पर)" (type Fard, owner's sample 64/2025, same
  step-per-paragraph pattern as 60(1) v6): VictimType लड़की / लड़का switches every word (पीड़िता/पीड़ित, खड़ी/खड़ा, पुत्री-पत्नी chips or पुत्र;
  लड़का hides LadyConstable — नाम पता by the officer, "पुलिस अभिरक्षा"); MatchBy (फोटो / परिजनों से पहचान / नाम पता); Pahar from RecoveryTime
  (टार्च at night); सूचना InformRel + "वादी मुकदमा" tick + name / mobile (@FIR complainant). FIRNo / Sections from @FIR.
- फर्द rule (owner): a फर्द can have several accused, each with their own recovered things; a thing is मुकदमे का माल (its own
  मु0अ0सं0 / धारा), अवैध शस्त्र, or अभियुक्त की अपनी चीज़ (→ "निजी वस्तु है, जिसे कब्जे पुलिस में लिया गया"). Engine pieces
  (formatDerived.ts + templateEngine): item_group column `flags` (choice → isCase/isArms/isOwn), `fallback` (empty → form value),
  per-row column `showIf` (ItemGroupInput), group `groupInto` (items joined into Accused[].found), `copy` (form values into rows — a row
  can't hold {{Key}}: "{Key}" inside "{{Key}}" is eaten by the row filler), `weight` (kg + gm → "01 किलो 200 ग्राम" + total), token
  `{{uniq:…}}` (each, duplicates once).
- `sys-fmt-fard-maal-masruka-shastra` "फर्द बरामदगी माल मसरुका / अवैध शस्त्र व गिरफ्तारी (एक या अधिक अभियुक्त)" (Fard, owner's 37/24 sample):
  Accused cards (+ say) and Items cards (who chip, what, from, kind; case/dhara fallback FIRNo/Sections; arms, said, chamber, huliya,
  source); heading lists case + arms items and each मु0अ0सं0 once (uniq) + arms धारा; per-accused जामा तलाशी line; licence line per weapon.
- `sys-fmt-fard-ndps` "फर्द बरामदगी अवैध मादक पदार्थ … NDPS एक्ट (धारा 50 सहित)" (Fard, owner's 8/20 sample): Drug dropdown (गांजा →
  oblique गांजे via if) + Dhara; Accused cards with look / where / carry / plan / extra / kg / gm / source; TotalWt from `weight`; धारा 50
  consent + GazOfficer / GazMobile / GazResult; रात → "व रात्रि का वक्त होने की वजह से"; ArrestDate for after midnight; ई-साक्ष्य / Light.
- केस डायरी formats (owner, started): `sys-fmt-cd-nirikshan-ghatnasthal` "निरीक्षण घटना स्थल (नक्शा नजरी व ई-साक्ष्य वीडियोग्राफी)" v2 (Case Diary,
  plain text — no layout marks): Pointer वादी / अन्य (OtherName + optional OtherDetail → first mention full, later "<name> उपरोक्त"),
  Where साथ लेकर गये / घटना स्थल पर मौजूद (only the first adds "…को साथ लेकर घटना स्थल आया।"), PLACEOFINCIDENT (@FIR.ghatnasthal), Mark (A),
  item_group Dirs (दिशा choice + what), LAT/LONG type decimal (default 26. / 81.), ESakshya की गयी (+ required number SID) / तकनीकी समस्या /
  नहीं लिखना. Old v1 in `docs/format-backups/cd_nirikshan_ghatnasthal_v1.json`.
- `sys-fmt-cd-medical-avlokan` "मेडिकल अवलोकन — MLC / इमरजेंसी रजिस्टर / एक्स-रे / BHT (1 से 3 व्यक्ति)" (Case Diary, plain text, owner's samples):
  fixed person slots p1..p3 (p2On / p3On ticks, p3On shown only with p2On) — role chips, name, rel, father, addr, age; per person ticks
  pNMlc / pNEr / pNXray / pNBht open their boxes (showIf). Output grouped by document: MLCs (with "थाना कार्यालय से … प्राप्त हुआ है" intro,
  डॉक्टर की राय, MlcWeapon), इमरजेंसी रजिस्टर, एक्स-रे, then one BHT intro (मजरूब / मजरूबगणों by count via nested ifs) + BHT paras.
  Supplementary not yet (owner: later as a 5th tick).
- `sys-fmt-cd-doctor-bayan` "चिकित्सक (डॉक्टर) का बयान — मजरूब / पीड़ित के मेडिकल / इलाज के सम्बन्ध में" (Case Diary, plain text, owner's
  sample): up to 2 doctors (d2On) — Hosp, Name, Post, Who chips, Search tick (तलाश… मौजूद मिले), Shown (what was shown), item_group dNPat
  (role, name, bharti tick → "…से … तक भर्ती कर दवा-इलाज" else "…का मेडिकल परीक्षण", from, to, inj), Extra, Close + "यही मेरा बयान है।";
  2nd doctor opens "तत्पश्चात मैं …".
- `sys-fmt-cd-panchayatnama-pm-avlokan` "पंचायतनामा / पोस्टमार्टम — अवलोकन व सभी बयान (पंच, उ0नि0, आरक्षी, चिकित्सक)" (Case Diary, plain text,
  owner's samples; generator `scripts/build_panchayatnama_pm.py`, tests `scripts/test_panchayatnama_pm.ts`): 6 ticks doPan / doPm / doBayanSI /
  doBayanCo / doBayanPanch / doBayanDoc (each prints its part; only-PM wording "की मूल … प्राप्त हुई है जिसका"); Panch = item_group (mahila, own
  text; `copy` Story1/Story2/BodyPlace/DName); docMahila, doViscera, optional DocInjury. `tidyRepeats` drops blank lines at the very top.
  All 6 चरण done. चरण 6 (bell): `src/lib/pmBayan.ts` (pure; tests `scripts/test_pm_bayan.ts`) — pending = पंचायतनामा part done (not 'old') and < 6/6;
  base = PanDate in last_values_json, else the pan tick day; due from day 7 (`PM_BAYAN_AFTER_DAYS`), red from day 15. सूचनाएँ card kind 'pm'
  ("पंचनामा बयान", progress n/6, route FIR karyvahi tab, filter chip) via noticeRepo `getPmBayanRows`; phone alert `pmBayanService.ts`
  (`kind: pm_bayan`, 9 AM daily summary, data.route; setting notifPmBayan; resync from setKaryvahiSubSteps + syncAppNotifications).
  चरण 5 done (instant filling): saving the PM format stores its values in fir_karyvahi.last_values_json (entry `pmValues` → applyPmPartsFromEntry);
  FormatFillPanel (केस डायरी कार्यवाही) opening the PM format merges `getPmPrefill(firId)` = `prefillPmValues(last, map)` (last values; only parts
  still left ticked; all 6 done → format's own ticks) after the context defaults, before a draft.
  चरण 4 done: `pmPendingInfo(k)` (null unless PM and < 6/6) → card badge "⏳ लंबित · n/6" + "बाकी: …" line (karyvahi tab; its लंबित filter /
  top count already follow isKaryvahiDone), Add Entry karyvahi list chip "⏳ n/6 · m बाकी", pending-actions chip + बाकी line (done = isKaryvahiDone).
  चरण 3 done: done rule `isKaryvahiDone` (PM karyvahi = 6/6, others execution_count > 0) — used by recalcExecutionCount (is_completed) and the
  karyvahi tab (card / ring / filters / diary queue). Format save in add-case-diary-karyvahi: entry `pmParts` (from doPan… via
  `partsFromFormatValues`; another format → []) → `applyPmPartsFromEntry(firId, karyvahiId, entryId, parts, getParchaNumber())` (entry's karyvahi, else
  the FIR's first PM karyvahi; ticks carry entryId + पर्चा). deleteEntry / deleteCaseDiary → `clearPmPartsForEntries` (lazy import). One-time migration
  `v360_pm_substeps_legacy` (_layout MIGRATIONS): PM karyvahis written before → all 6 "पहले से".
  चरण 2 done: karyvahi card checklist — `src/lib/karyvahiSubSteps.ts` (pure; tests `scripts/test_karyvahi_sub_steps.ts`): 6 parts pan/pm/si/co/panch/doc
  (formatKey doPan…), `isPmKaryvahi` = step_code RTA_PM_DEATH / ABS_INQUEST_PM / CHM_INQUEST_PM / MUR_INQUEST / DWD_INQUEST_SDM or a name with
  पंचनामा/पंचायतनामा + पोस्टमार्टम/शव परीक्षण (not जब्ती/बरामदगी); column fir_karyvahi.sub_steps_json (`setKaryvahiSubSteps`); card (tabs)/karyvahi.tsx
  `PmSubStepsPanel`: "चेकलिस्ट n/6" + bar (amber → green at 6/6), rows tap = manual tick, "पर्चा NN" note, "बाकी n लिखें →" opens DiaryActionSheet.
  Default karyvahi (owner option ख, death cases only): already seeded by the crime-type playbooks — nothing extra added.
- घटनास्थल = ONE card "घटनास्थल निरीक्षण" (owner): `src/lib/karyvahiSubSteps.ts` is now generic — `ChecklistDef` (PM_DEF, SCENE_DEF), `checklistOf(k)`,
  `checklistForFormat(id)`; steps may be `optional` (progress / done / pending chips count required parts only; card shows "+ वैकल्पिक n/m"). SCENE_DEF:
  nir / sur / photo optional (narrative or a tick by hand), esakshya + naksha required; format `sys-fmt-cd-nirikshan-ghatnasthal` ticks nir + naksha
  always and esakshya when ESakshya = की गयी / तकनीकी समस्या (note "तकनीकी समस्या"). New FIRs: the default "ई-साक्ष्य ऐप से वीडियोग्राफी" card and the
  playbook cards `SCENE_MERGED_STEP_CODES` (COM_SCENE_SECURE/PHOTO, COM_SITE_PLAN, MUR_SCENE_SECURE/PHOTO, MUR_SITE_PLAN, ATM_SPOT) are not added (old FIRs
  keep theirs). Card "जानकारी" = `src/lib/sceneKnowledge.ts` (overview + ① निरीक्षण … ⑤ नक्शा नजरी built from the merged cards' texts; via
  resolveKnowledgeSections, Hindi). Entry save → `syncEntryChecklist(firId, karyvahiId, entryId, formatId, values, parcha)` (clears the entry's ticks
  everywhere, then ticks the matching card; keeps values for `getChecklistPrefill`). Migration `v370_scene_substeps_legacy` (written → 5/5 "पहले से").
  Bell: `src/lib/sceneAlert.ts` (tests `scripts/test_scene_alert.ts`; FIR date + 3 days, red from 7, only up to day 30), card kind 'scene' ("घटनास्थल"),
  `sceneAlertService.ts` (`kind: scene_gap`, setting notifSceneGap), noticeRepo `getSceneRows`.
- Merged cards (owner's list 2–10 + 12; 1 वादी बयान and 11 नकल चिक/रपट left for later): in a NEW FIR `mergeSeedItems` (karyvahiSubSteps.ts, pure,
  run in seedFIRKaryvahi) folds 2+ playbook cards of one def into ONE card (title, step_code CK_MED / CK_FSL / CK_ACC / CK_WPN / CK_CCTV / CK_WIT /
  CK_MOT / CK_DIG / CK_END, best priority; a single code stays as it was) and PM_DEF.mergeCodes (MUR_PM_SEND/REPORT, DWD_MEDICAL_CAUSE, CHM_DEATH_CAUSE)
  into the FIR's पंचनामा card (+ optional part "शव पोस्टमार्टम हेतु भेजा"); column fir_karyvahi.merged_codes keeps the folded codes. Old FIRs unchanged
  (defs match only the CK_* code / exact title). Parts carry `codes` (their folded cards) and `entryName`. Formats that tick: medical-avlokan →
  mlc/xray/final, doctor-bayan → dr, notice-35-3 → arrest, abhiyukt-bayan-35-3 → arrest + interrog, fard_jabti → FSL jabti, fard_baramadgi →
  अभियुक्त recovery (`moreFormats`, `partsForFormat`); instant filling only for `prefill` defs (PM, घटनास्थल).
  "हिस्सा चुनें" (part A): add-case-diary-karyvahi shows part chips under a checklist card → entry name = part's entryName (printed in the पर्चा),
  entry `ckPart` (from the name when a saved entry is reopened — `partByEntryName`), `ckDirty` → `syncEntryChecklist(…, pickedPart)`; a pick is a
  tick with `pick: true` — changing only the pick keeps the entry's format ticks (`removeEntryPicks`). "जानकारी": `src/lib/mergedKnowledge.ts`
  (overview + ①… per part with the folded cards' texts from all playbooks; folded extras on the PM card as "＋ …"), via resolveKnowledgeSections(…, card).
  No new bells for these (owner to decide).
- मेडिकल card = 7 parts (owner, sample approved): MED_DEF (karyvahiSubSteps.ts) mlc MLC · final BHT · xray एक्स-रे · ct सीटी स्कैन · sup सप्लीमेंट्री
  रिपोर्ट · dr डॉक्टर बयान (इलाज करने वाले) · drsup डॉक्टर बयान (सप्लीमेंट्री बनाने वाले); required = mlc + dr, rest optional; "चोटों की फोटोग्राफी"
  dropped (ATM_INJ_PHOTO stays its own card); ids mlc / dr / xray / final kept so old ticks stay. Matches CK_MED AND the single playbook card
  "पीड़ित की एमएलसी/चिकित्सा जाँच" (COM_MLC / ATM_MLC — `MED_SINGLE_CODES`); migration `v380_med_substeps_legacy` (`migrateMedSubStepsLegacy`,
  `requiredDoneLegacy`): written single MLC cards → mlc + dr "पहले से" (optional parts left open). Ticks: medical-avlokan (v6; backup
  cd_medical_avlokan_v5_before_ct_sup.json) per shown person (p2 needs p2On, p3 needs p2On + p3On) Mlc/Er → mlc, Bht → final, Xray → xray, new pNCt
  (CtDate / CtHosp / CtNo / CtDoc / CtResult, after the एक्स-रे block) → ct, new pNSup (SupDate / SupHosp / SupDoc / SupMlc / SupOpinion, at the end) → sup;
  doctor-bayan (v5; backup cd_doctor_bayan_v4_before_sup_kind.json) new dropdown d1Kind / d2Kind इलाज करने वाले (default) / सप्लीमेंट्री बनाने वाले
  (`MED_SUP_KIND`; opening "…का मेडिकल परीक्षण के बाद सप्लीमेंट्री (पूरक) रिपोर्ट बनाने वाले चिकित्सक", rows "…की सप्लीमेंट्री (पूरक) रिपोर्ट मेरे
  द्वारा तैयार की गयी थी।") → dr / drsup. Tests in scripts/test_karyvahi_sub_steps.ts + test_person_cards.ts.
- गवाह + वादी cards (owner; only the checklist items for now — formats later): WIT_DEF = n179 धारा 179 BNSS नोटिस तामील · idproof पहचान पत्र ·
  eye बयान (required) · b190 धारा 190 BNSS बंध पत्र · family · lastseen · other (all but eye optional = "preferable"). New `VADI_DEF` (kind 'vadi', NOT
  in MERGED_DEFS so the card keeps its own जानकारी) on "वादी/वादिनी का बयान" (default card) + "वादी/पीड़ित का विस्तृत बयान" (COM_VICTIM_STMT): n179 ·
  idproof · stmt बयान (required) · b190. ChecklistDef `defaultPart` (a plain diary entry on the card ticks stmt — syncEntryChecklist) + `doneByWriting`
  (written card stays done like before — isKaryvahiDone / pmPendingInfo); migration `v390_vadi_substeps_legacy` (written → stmt "पहले से").
  No format ticks n179 / b190 yet (179 notice format exists; 190 बंध पत्र format still to be made — owner to send a sample).
- वाहन card (owner, sample approved; सड़क दुर्घटना): `VEH_DEF` (MERGED_DEFS, host CK_VEH "वाहन (जब्ती, प्रपत्र, निरीक्षण, अवमुक्त)") — a NEW FIR folds
  RTA_VEHICLE_SEIZE + RTA_MECH_INSPECT into it; an old FIR's single RTA_VEHICLE_SEIZE card matches too (migration `v400_veh_substeps_legacy`: written →
  required parts "पहले से"). Parts: jabti (फर्द जब्ती; fard_jabti — syncEntryChecklist now prefers the entry's OWN card when its def knows the format,
  else checklistForFormat → FSL) · gd · prapatra (sys-fmt-cd-vahan-prapatra-avlokan) · dlrc (optional) · tech · release (optional). SubStepDef `openFormat`
  (gd sys-gd-fmt-vahan-dakhila, dlrc sys-fmt-rto-dl-rc, tech sys-fmt-vehicle-technical-inspection, release sys-fmt-vehicle-release — not केस डायरी
  formats): card row "📄 प्रारूप" (PmSubStepsPanel) → formats/fill?…&callingModule=KARYVAHI&firId&ckK=<card>&ckP=<part>; generating calls
  `tickChecklistPart` (firKaryvahiRepo) → `tickFromFormat` (by 'auto', note "प्रारूप · dd/mm/yyyy"; subStepNote shows an auto note without पर्चा).
- `sys-fmt-cd-abhiyukt-bayan-35-3` "अभियुक्त का बयान — 07 वर्ष या उससे कम सजा (धारा 35(3) BNSS नोटिस तामील सहित)" (Case Diary, plain text, owner's
  sample): item_group Accused (name, rel, father, addr, mobile, age, mahila, own) — one / woman / many wording like the 60(1) फर्द; Bailable
  tick; per-row "बयान अभियुक्त(ा) — …" para, own text or default "जुर्म से इंकार… सफाई जरिये अधिवक्ता… बता रहे / रही हैं" (nested {?own|…{?mahila|…}…}).
  v4 (owner, sample approved; backup docs/format-backups/cd_abhiyukt_bayan_v3_before_person_card.json): `Accused` = person_group card (like मुकदमा /
  वादी: पूरे app से सुझाव, सम्बन्ध chips, पता हिस्सों में, "＋ और जानकारी"); "महिला है" tick gone (पुत्री / पत्नी / ट्रांसजेंडर → अभियुक्ता). Key options:
  `asRows` (formatDerived: cards → the old row JSON name / rel / father / addr / mobile / age / mahila / own, so the {{each}} / {{count}} / {{any:…?mahila}}
  text is unchanged), `cardBadge` / `cardBadgeF` (badge अभियुक्त / अभियुक्ता by the सम्बन्ध), `addLabel`, `cardText` {field "own", label, placeholder} =
  one typed box under every card. PersonGroupInput prop `formatOptions` (= key.dropdown_options; `cardOptionsOf`) passed by formats/fill, PP + न्यायालय
  fill-format and the केस डायरी कार्यवाही panel — any format's person card can use these options. Default @FIR.accused_cards (person markers are not
  auto-filled, as for every group). Test in scripts/test_person_cards.ts.
- `sys-fmt-cd-vahan-prapatra-avlokan` "वाहन प्रपत्र अवलोकन — आरसी / परमिट / इंश्योरेन्स / फिटनेस / प्रदूषण" (Case Diary, plain text, owner's lines):
  vehicle + owner typed once (VehNo, Chassis, Engine, OwnerName, s/o w/o d/o, father, address), one tick per document (doRC default on) opening
  its boxes; each document = its own line "अवलोकन आरसी.......... Reg No … ।" (+ " बाद अवलोकन संलग्न सीडी है।" by doCD); blank parts left out.
- `sys-fmt-bnss126-prarthna` "प्रार्थना पत्र जांच में 126/135 की कार्यवाही" = the मुकदमा one with आवेदक / नाम-पता / प्रा0 पत्र तिथि
  instead of FIRNO/SECTION (seed_version 1).
- Every धारा / Sections key in the predefined formats (SECTION / Sections / Section / hNSec / hNDhara / BadhSection / GhatSection /
  NewSections, 37 keys in 25 formats) is field_type "multiline" (owner; seed_version +1 each). New धारा keys: multiline too.
  Their growing box starts at ONE line (owner, option क — was 2 like every autoGrow box): `isDharaKey` (formatDerived.ts: LINES_KEY name rule or a
  label starting धारा; 44 keys in the seed, test in test_format_derived.ts) → FormatKeyField `growProps` adds `autoGrowMinLines: 1` (Input prop, default 2).
  Other growing boxes (विवरण, हमराह, सेवा में …) still start at 2 lines; the केस डायरी कार्यवाही panel keeps its fixed height.
- हमराह boxes (owner): all 13 हमराह text keys (Hamrah in 11 formats, 60(1) फर्द TeamMembers + LadyConstable) are field_type "multiline" (autoGrow
  box grows with the names) + key option `{"oneLine": true}` → deriveFormatValues `oneLineText` prints ONE clean line (lines joined ", ", extra
  spaces / blank lines / ",," dropped) and a grey `placeholder` example (seed_version +1 each; backup docs/format-backups/hamrah_before_multiline.json;
  tests in scripts/test_format_derived.ts). New हमराह keys: the same.
- बढ़ने वाले box की छपाई (owner): deriveFormatValues tidies EVERY multiline value for the report (box keeps the typed text) —
  `multilineModeOf` (formatDerived.ts): 'lines' when key option {"lines": true}, key name ends SECTION/Section(s)/Sec/Dhara, or label has
  सेवा में / किसको / संलग्नक / starts with धारा → `tidyLines` (typed lines kept; extra spaces, 2+ blank lines, top/bottom blanks dropped);
  else 'flow' ({"flow": true} forces) → `tidyFlow` (same + a single Enter joined with a space → one running paragraph wrapping by A4; blank
  line = new paragraph). Seed: 50 lines (42 धारा + 6 सेवा में + 2 संलग्नक; धारा keys now 43 after the h5 merge), 92 flow. KeyDefForRender has `label`. Tests test_format_derived.ts.
- अक्षांश / देशान्तर (owner): the 3 PP जांच formats (janta-darshan, jaanch-aakhya, samadhan-diwas) Lat / Long = field_type decimal, default
  "21." / "81." (seed_version +1; backup docs/format-backups/pp_lat_long_before_decimal.json). The केस डायरी निरीक्षण घटना स्थल LAT / LONG keep 26. / 81.
- Format field type "time" (owner, sample approved; "गिरफ्तारी का समय" everywhere): `FormatKeyTimeInput` (input.tsx; looks like the date box, 🕐, shows
  "13:30", ✕ empties) → `TimePickerModal hour24` (hour wheel 00–23, no AM / PM, big "13:30" + small "दोपहर 1:30" via `timeWordHi`, chips अभी / 10:00 /
  14:00 / 18:00 / 22:00 — chips remount the wheels with `jumpKey`; `onClear` → "समय हटाएँ"; the 12-hour picker for reminders unchanged). Value SAVED as
  "13.30" (dot) so "समय करीब {{ArrestTime}} बजे" and the फर्द पहर rule (paharFrom) read it as before; an old typed non-time shows as typed. Rules pure
  `src/lib/time24.ts` (parseTime24 / printTime / showTime / pickerTime / timeWordHi; tests scripts/test_time24.ts). Seed: `ArrestTime` in the 7 × 170
  formats (label "गिरफ्तारी का समय (24 घंटे)") + 3 फर्द (60(1), माल मसरुका / शस्त्र, NDPS) = field_type time; अभियुक्त दाखिला `ArrestDetail` sentence slot
  `time` = slot type "time" (SentenceFieldInput SlotSheet → the same picker; optional → समय हटाएँ). seed_version +1 each (11 formats); backup
  docs/format-backups/arrest_time_before_24h_box.json. FieldType union has 'time'.
- Format field type "decimal" (FormatKeyInput → Input type 'decimal': digits + one "."; for अक्षांश / देशान्तर). "number" strips the "." — never use
  it for lat/long. ✕ / 📋 on every typed format box except date.
- टाइप करते समय वाक्य (owner, sample C + ⛶ पूरा देखें approved; ALL formats): while a typed format box (text / multiline / number / decimal,
  incl. the मु0अ0सं0 / न्यायालय / सेवा में boxes) has focus, a green strip between its label and the box shows the report sentence it goes into,
  typed part yellow, empty → "______" (amber); "⛶ पूरा देखें" → full-screen sheet (white paper, this box yellow, other filled boxes green, scrolled to
  it; "✎ खाने पर वापस" / ✕ / back refocus the box). Display only — the report is built as before. Rules pure `src/lib/liveSentence.ts` (tests
  `scripts/test_live_sentence.ts`): values wrapped in private-use marks U+E000–E003 (`wrapValues`, retry with only the current box), `sentenceSegments`
  (previous "।" / line → next "।" / line, long sides cut with …), `fullSegments`. UI `components/formats/LiveSentence.tsx`: `LiveTemplateProvider`
  (template, title, extra = workspace pills) in formats/fill, प्रार्थना पत्र + न्यायालय fill-format and the केस डायरी कार्यवाही panel; `useLiveSentence`
  in FormatKeyField (input.tsx) → Input `aboveBox` slot + ref / onFocus / onBlur (wrappers FormatCase/Court/SewaInput get `live`). Report rebuilt
  150 ms after typing stops. Box not in the report yet (a choice / list hides it) → muted note instead of a sentence.
- पंक्ति वाली field (item_group) cells (owner, sample approved; every format): a 'choice' column = the usual format choice (input.tsx passes
  `renderChoice` → FormatKeyDropdownInput: compact pills, or the ▾ menu when they don't fit one line — e.g. निरीक्षण घटना स्थल's 8 दिशाएँ; was big
  10-radius boxes on 3 lines); 'ref' chips = pills; text cells (`ItemTextCell`): label without "(जैसे: …)" — that part is the grey placeholder only
  (`splitCellLabel`, hintParts.ts), green THEME primary border while focused, and the live report sentence above the box — `useLiveSentence(…, cell)`
  with `{row, col}` (liveSentence.ts `wrapCell` / `wrapValues(…, cell)` wrap just that cell; ItemGroupInput gets `allKeys`). Tests in test_live_sentence.ts.
- Ticks in one line (owner, sample approved): checkbox keys with option {"tiles": {"id", "title", "short", "sub", "need"}} (same id) = ONE row of
  tiles — heading + ⓘ (first member's hint), equal tiles (short bold + sub small), tap on / off (green border + tint + ✓), "✓ n पत्र बनेंगे" / red need
  text. Rules pure `src/lib/tickTiles.ts` (tileCfgOf / tileGroupOf — the first member in sort order draws the row, the others render null; tileOn),
  UI `components/formats/TickTiles.tsx`, hooked in FormatKeyField (input.tsx, needs allKeys + allValues → all 4 fill screens). Values / text unchanged.
  Used by 183 बयान doL1–doL3 "पत्र 1 / 2 / 3" (seed_version 9; backup docs/format-backups/bayan_183_before_patra_tiles.json). Tests scripts/test_tick_tiles.ts.
- Format tick look (owner, design B): `FormatKeyCheckboxInput` = a row with title + small ⓘ (`HintLink iconOnly`) and a muted note under it
  (`splitTickLabel`: text before the first ":" / "—" / "(…)" = title, never inside a quote), on / off switch on the right; no bold green label /
  thick border any more. Value unchanged.
- Format field type "checkbox" (`FormatKeyCheckboxInput`, value "हाँ" / empty) + tokens `{{if:Key|text}}` /
  `{{ifnot:Key|text}}` (templateEngine `_applyIfTokens`, Step -2, inner tokens allowed). `**…**` in a [[विवरण]] paragraph =
  bold words (print/editor/Word; editor <b> in body → ** on the way back; stripped in plain text). Used by the 170 चालानी
  "14 दिवस रिमांड" tick.
- Format field type "dropdown" = option chips (`FormatKeyDropdownInput` in components/ui/input.tsx, options via
  `parseDropdownOptions`: JSON strings / {value,label} / comma list). Every `pad` (पद/रैंक) key is a dropdown
  उपनिरीक्षक / निरीक्षक (default उपनिरीक्षक) — seed (7 formats, seed_version bumped) + idempotent UPDATE in database.ts
  for formats made in the app.
- Formats → जनरेटेड रिपोर्ट (`formats/preview.tsx`): `GeneratedReportView wordExport` shows a ".doc" button (owner; was "Word (DOC) एक्सपोर्ट") instead of PDF;
  unedited marked format → its editor HTML, else the edited content. Other screens keep PDF.
- हाल के कार्य (owner): every report generated from a predefined format is kept forever in table `report_records` (marked text +
  edited HTML; schema.ts) — saved from formats/fill (module = callingModule GD/NK or format_type), nyayalay / prarthna-patra
  fill-format and केस डायरी कार्यवाही (`saveReportRecord`; same format again within 15 min replaces it). Rules `src/lib/reportRecordCore.ts`
  (summary मु0अ0सं0 + person/vehicle, module labels, day groups; tests `scripts/test_report_records.ts`), repo `db/reportRecordRepo.ts`,
  screen `(app)/recent-tasks.tsx` (search, आज/इस हफ़्ते/सभी, खोलें/Word/हटाएँ), reopen = `reportRecordOpen.ts` → formats/preview via the
  bridge (recordId; edits saved by `updateReportRecordEdit`). Home "आज का सारांश": the old रिमाइंडर tile (opened मुकदमा) is now
  "हाल के कार्य" (आज / इस हफ़्ते counts). Plain text of `[[तालिका]]` rows drops the "(12mm)" / "#" helpers.
- प्रारूप भरें screen = M3 (owner, GD वापसी sample approved, option ख = EVERY format on `formats/fill`): fields in numbered section cards
  `FillSection` (card, radius 16, outlineVariant border, number circle in the format-type colour): runs of plain boxes = "खाने भरें"
  (format.fill.secFields), runs of डिब्बे (tick_group + TickCards) = "क्या-क्या किया" (secWork, "n चुना" pill = chosen members), workspace boxes =
  "थाना / अधिकारी (सेटिंग से)" (secAuto; AutoValuePills `bare` = no own heading). Labels inside = 13px semi-bold foreground via
  `StrongLabelContext` (input.tsx `FieldLabelText` on the 5 format label sites; other screens keep the small grey label). "रिपोर्ट बनाएँ"
  (format.fill.generate, was "रिपोर्ट उत्पन्न करें" gold #C9A227) = THEME primary green in a bottom bar under the ScrollView, always visible,
  hidden while the keyboard is up; the error banner (ROLES errorContainer) sits in that bar above the button. Scroll padding 16. PP / न्यायालय
  fill-format and the केस डायरी panel unchanged.
- Fill-screen drafts (owner): a format ALWAYS opens empty (defaults + workspace + FIR context only).
  Module path (formats/fill with callingModule GD/NK/KARYVAHI, nyayalay + prarthna-patra fill-format): half-filled form → AsyncStorage
  via `src/lib/fillDraft.ts` (scope + formatId + firId/docId/mode), offered by `DraftResumeBanner` ("अधूरा ड्राफ़्ट जारी रखें" / हटाएँ);
  back dialog "छोड़ें" deletes it, "ड्राफ्ट सेव करें" keeps it, a generated report deletes it. Direct path (Formats list, no
  callingModule): "ड्राफ्ट सेव करें" → `saveDraftRecord` = report_records row status 'draft' + values_json (columns via _ensureColumn),
  shown in हाल के कार्य as "अधूरा" → "आगे भरें" opens formats/fill?draftId=…; generating deletes the draft row. Home counts skip drafts.
  Universal-key pills (थाना / जनपद / नाम) on formats/fill: an edit goes into values AND autoValues; generate merges `{...values, ...autoValues}`
  so the pill text is what the report gets (workspace setting unchanged). केस डायरी कार्यवाही panel keeps its own in-screen draft.
- Fill screens made alike (owner; केस डायरी कार्यवाही panel NOT touched): shared `components/formats/AutoValuePills.tsx` = the editable
  "वर्कस्पेस से स्वतः भरा गया" pills (Hindi names `AUTO_PILL_LABELS_HI`: थाना / जनपद / अधिकारी का नाम, वाद सं0 …; an edit goes into the report
  values, never the settings) on formats/fill, prarthna-patra + nyayalay fill-format (न्यायालय: कागज़ values too). प्रार्थना पत्र / न्यायालय
  fill-format now also send `markedText` (keepMarkers) in their draft stores; `src/lib/reportLayout.ts` (pure; tests `scripts/test_report_layout.ts`):
  LayoutTrack {plain, marked}, `appendTrack`, `markedToSave` (only while the box text is unchanged), `layoutSource` → `markedToEditorHtml` (data-fmt
  editor HTML, same as formats/fill) so A4 / .doc keep तालिका / bold / बीच … Column `report_marked` on prarthna_patra_reports + nyayalay_reports
  (saveReport / saveNyayalayReport optional last arg). `components/common/ReportExportButtons.tsx` (A4 प्रीव्यू = exported `PrintPreviewModal`
  from DocumentEditor + .doc via exportReportToDocx; size large / small, `wordOnly`): PP आख्या box, PP detail आख्या card (report_marked first),
  बीट सूचना / NCR take-action (.doc only). न्यायालय रिपोर्ट (`nyayalay/[docId]/report.tsx`, owner): the रिपोर्ट box is now the same `DocumentEditor`
  as the प्रार्थना पत्र आख्या (value = editor HTML; a format draft → `markedToEditorHtml(markedText)` else `toEditorHtml`, replacing the box like before;
  old saved report_marked → its editor HTML; report_marked now saved ''), `HeaderDocButton` alone in the header; अंतिम सहेजें = full-width
  button at the bottom (under फर्द जाँचें + the ⓘ निस्तारित note; owner); back dialog (owner sample): ⚠️ "रिपोर्ट सहेजी नहीं गई", ✓ अंतिम
  सहेजें (module blue + "कागज़ निस्तारित हो जाएगा"; grey / off when already निस्तारित), "बिना सहेजे बाहर जाएँ" (red outline), "रद्द करें — यहीं रहें";
  dirty = plain text / date differ from what the screen opened with (`baselineRef`; loading the saved report is no change); the GeneratedReportView row कॉपी /
  साझा / A4 / .doc / संपादित and "Report content will appear here." are gone (owner: no copy / share icons); label "रिपोर्ट", placeholder
  nyayalay.report.editorPlaceholder; FardCheckButton + validation read htmlToPlainText.
  Look (owner, later): rectangular boxes, one per line (label above — like थाना / जनपद on the person card), order अधिकारी का नाम → थाना → जनपद
  then the rest, no ✎ icon (owner), placed at the BOTTOM of the form (just above the error banner / generate button). Workspace keys are REQUIRED (owner: "बदल सकें,
  पर खाली न छोड़ सकें"): an empty setting now still gets its box (`withEmptyWorkspaceKeys`), red border + "भरें" while empty (`isRequired` =
  `isWorkspaceKey`), and generate is blocked by `emptyWorkspaceKeys(autoValues)` ("नीचे ये खाने भरें: …") instead of the old settings-only check.
  कागज़ values on न्यायालय stay optional. Tests in scripts/test_workspace_default.ts.
- Report → Word: `src/lib/reportDocxExport.ts` (`buildReportDocx` mirrors renderLetterHtml: page per letter, Kokila 16pt,
  0.5in margins, marks/data-fmt honoured; `exportReportToDocx` → share sheet). निरोधात्मक: card long-press menu + editor
  header button via `src/lib/nirodhatmak/karyvahiDocx.ts`.
- निरोधात्मक add/edit (owner): NO "कार्यवाही प्रकार" box (the "कार्यवाही दिनांक" box stays, owner changed his mind). The card's middle line
  (proceeding_type column) = the format title without धारा numbers (`cleanFormatTitle` in `src/lib/nirodhatmak/nkCardMeta.ts`, tests
  `scripts/test_nk_card_meta.ts`: "बीट सूचना 126/135 की कार्यवाही" → "बीट सूचना की कार्यवाही", "170/126/135 – PRV …" → "PRV …"); no format →
  the old type / "निरोधात्मक कार्यवाही". Title read via getFormatById (the bridge carries no title); format_title saved too. List filter प्रकार =
  the titles present on the cards (client side, nkMatchesFilters type).
- निरोधात्मक card checklist (owner: simple only — no dates/alerts/filters): 3 ticks `KARYVAHI_CHECKLIST` in nirodhatmakRepo
  (चलानी प्रेषित / नोटिस प्राप्त / तामील), column `checklist_json`, `setKaryvahiChecklist`; rows hidden behind a "चेकलिस्ट n/3 ▾" button on the card (green ✓ at 3/3; closed on every visit; pending pill stays visible).
  Always-visible 3-part progress bar under that row (owner): one part per item, filled amber, all green at 3/3, empty = muted 20%.
  "चलानी प्रेषण लंबित" until `prashit` is ticked: amber pill on the card, सूचनाएँ card kind 'nk' (bell count), and one
  9 AM summary alert per day from the day after the karyvahi date — rules `src/lib/nkChalani.ts` (tests
  `scripts/test_nk_chalani.ts`), scheduler `nkChalaniService.ts` (`kind: nk_chalani`, route /(app)/nirodhatmak; setting
  notifNkChalani; resync from repo create/delete/tick + syncAppNotifications).
  Card look = the home dashboard tiles (owner): THEME card surface; 2px line + faint tint by चलानी state (owner, design C): लंबित
  light red (#F87171 / #FEF3F3, dark #F8717199 / #292D24), प्रेषित light green (#4ADE80 / #F1FBF5, dark #4ADE8099 / #1C3526), follows the
  prashit tick at once (`onPrashit`); red module ring when selected, `shadow-sm shadow-black/5`,
  radius 16, padding 16; village 20px bold green #16A34A, type amber #D97706, dispute red, muted labels = mutedForeground, teal tinted badge.
  Search / Filter = design C (owner; same in हल्का): shared `components/common/FilterSheet.tsx` — `FilterSearchButton` (⚙︎ as SearchBar
  `trailing`, count badge), `ActiveFilterChips` (accent chips with ✕), `FilterSheet` (bottom sheet, one choice per group + सभी, सब हटाएँ /
  लागू करें (n)); THEME colours, accent = module colour (NK #DC2626, हल्का #0F766E). NK groups: प्रकार (DB query as before), तारीख आज/इस
  हफ़्ते/इस महीने/📅 तारीख चुनें (`range` + values from/to YYYY-MM-DD; से / तक boxes via FilterSheet `renderExtra` → `DateRangeBoxes` +
  DatePickerModal; only से = up to today, only तक = everything before; chip text via group `chipLabel`; `activeFilterCount(values, groups)`
  counts only group keys) + स्थिति चलानी लंबित/चेकलिस्ट अधूरी/पूरी (client side, `src/lib/nirodhatmak/nkFilter.ts`, tests `scripts/test_nk_filter.ts`);
  NK search box no longer collapsible. हल्का search (`halka/search.tsx`): प्रकार (6 types) filters the results (old quick chips that typed
  the type name removed); हल्का lists (`halka/analytics`): ग्राम पंचायत + प्रकार (badge) groups built from the rows.
  Design C everywhere (owner): मुकदमा (स्थिति + क्रम — sort is a `noAll` group with `defaultValue: 'newest'`), GD (one group = the old
  single filter), न्यायालय (स्थिति / तारीख / प्रकार), प्रार्थना पत्र (स्थिति / तारीख / प्रकार, accent #2D52B8), प्रारूप (filter with counts — counts from the search result without the type filter, so every chip keeps its number; "सभी (n)" via FilterSheet group `allCount`; System/User chips counted after the type filter, owner), ज्ञानकोष list (उप-श्रेणी, SOP with counts + System/User), चेकलिस्ट (System/User), जाँच गाइड (अपराध प्रकार); ज्ञानकोष
  home + फर्द = search only. No search box is `collapsible` any more. Same filter rules as before — only the UI moved into the sheet.
  Card ⋮ = small floating popup (Modal at the button, opens upwards near the bottom) संपादित/Word/हटाएं; press-and-hold = selection mode (header: सभी चुनें, batch Word export via
  `exportKaryvahisDocx` — one file, each report on a new page — and batch delete); back clears the selection.
- AI Copilot: no floating button any more. 🤖 header button — `CopilotHeaderBtn` auto-added by `AppHeader` on main
  modules (`isCopilotRoute`: mukadma/gd/nirodhatmak/nyayalay/prarthna-patra/knowledge, not add/edit/fill/select-format)
  and in `DashboardHeader` (home); opens via `src/lib/copilotStore.ts`; sheet mounted by `CopilotHost` (root layout,
  FIR layout with activeFirId).
- सूचनाएँ 🔔 in module headers (owner): `NoticeBellBtn` auto-added by `AppHeader` next to the 🤖 button (`isBellRoute` = isCopilotRoute +
  recent-tasks; not on add/edit/fill/editor screens), badge = `noticeBadgeCount(loadNoticeCards())` on focus → `/(app)/notifications`.
- Copilot online answers: `AIProviderManager.execute` → officer's own Gemini key if saved (`src/ai/geminiDirect.ts`:
  key in expo-sqlite localStorage `investsuite:gemini_api_key`, Settings → AI सहायक card; ListModels picks flash models,
  tries up to 3 on 404/429/503, joins non-thought parts, maxOutputTokens ≥ 4096, last 6 chat turns sent) else the
  Supabase `ai-copilot-provider` (MeDo-managed, NOT deployable from this repo; sandbox can't reach supabase.co).
  Failures carry a Hindi `error` → Copilot appends "⚠️ ऑनलाइन AI से जवाब नहीं मिला: …". Cloud only runs when
  setting aiReportGeneration is on.
- App font "AppSans" (owner, after the tablet test): Samsung's font setting (a handwriting font, and even "Default" = SamsungOne for English /
  numbers) drew text WIDER than Android measured it → short labels ended in "…" ("5 दिन ऊ…", menu counts ".."). Fix = our own font:
  assets/fonts/AppSans-{Regular,Medium,SemiBold,Bold}.ttf = static 400 / 500 / 600 / 700 cuts of the bundled Noto Sans Devanagari variable font
  (Hindi + English + numbers; fontTools instancer, names set to AppSans), registered as ONE Android font family by the expo-font plugin (app.json
  `android.fonts` → res/font/xml_app_sans.xml + `ReactFontManager.addCustomFont` in MainApplication) so fontWeight picks the right file.
  `src/lib/appFont.ts` APP_FONT; selectableText.tsx puts `{fontFamily: APP_FONT}` UNDER every Text and TextInput style on Android (own fontFamily —
  serif, monospace, SERIF_HINDI — still wins; TextInput statics like State copied over); typography.ts T.* android = 'AppSans' (was the
  useFonts 'NotoSansDevanagari' variable file — no bold face, bold fell back to the phone font). Native → new APK; an old APK just falls back.
- Text wrapper `src/lib/selectableText.tsx` (imported first in index.ts): selectable text app-wide (not inside
  Pressable/Touchables; on Android only text of 60+ chars by default — a selectable short label is drawn by a different
  text view than the one that measured it, wraps, and the 2nd line is hidden: "चेकलिस्ट प्रगति" → "चकालस्ट", builds 20–22); on Android: textBreakStrategy forced to 'highQuality' unless numberOfLines=1 + explicit
  'simple' ('simple' splits a letter from its matra → "चकालस्ट", hidden 2nd line — build 21 regression), and
  Hindi text (Devanagari in children) gets lineHeight ≥ 1.5×fontSize (also when includeFontPadding is off);
  maxFontSizeMultiplier 1.2 by default. Never use textBreakStrategy "simple" on text that can wrap.
  Button labels (owner, app-wide): Android "highQuality" measures Devanagari too wide → empty space in buttons and a hidden 2nd word
  ("Word (DOC) एक्सपोर्ट" → "Word (DOC)"). So a Hindi label INSIDE a Pressable/Touchable (NoSelectContext), plain text only, ≤ 24 chars, no
  numberOfLines of its own → numberOfLines 1 + "simple" automatically (`BUTTON_LABEL_MAX_LEN`); tight spots show "…". GeneratedReportView labels
  also set it explicitly.
- Touch feedback app-wide (owner, sample C "Ripple + हल्का दबना"): `selectableText.tsx` `wrapPressableWithFeedback` (Pressable only;
  TouchableOpacity / Highlight keep their own) — Android ripple `rgba(128,128,128,0.22)` + rounded ones shrink to 0.97 while held (press state =
  wrapper re-render; children element unchanged). Rules pure in `src/lib/pressFeedback.ts` (tests `scripts/test_press_feedback.ts`): needs onPress /
  onLongPress, not disabled; own `android_ripple` (even null) wins; nothing on backdrops (position absolute, or flex ≥ 1 without radius); shrink only
  with a border radius, no own transform, no style function. To switch it off on one Pressable: `android_ripple={null}` (ripple) / a transform.
- Dark mode: never hard-code a dark text colour ('#111827') on bg-card / bg-background — use className `text-foreground` and
  `...(selected ? { color: ACCENT } : {})` — NEVER `color: x ? A : undefined` (the undefined wiped the theme colour on the phone: केस डायरी
  कार्यवाही list names dark on dark, owner; all 9 such places changed) (fixed: crime-type + rank pickers in add-fir, karyvahi picker in add-case-diary-karyvahi,
  न्यायालय checklists, sys-format menu, प्रार्थना पत्र report rows + editor); light header strips → `bg-secondary`. view-case-diary
  actions (जानकारी / प्रविष्टियाँ / A4 / निर्यात) sit in ONE row under the header (in the header they ran off-screen): 4 equal flex-1 buttons,
  height 34, radius 10, label numberOfLines 1 + simple (Android measured the Hindi labels too wide), colours per theme (owner).
- Justify while typing (owner, sample approved): DocumentEditor EDITOR_CSS `text-align: justify` (lines with their own inline alignment — format
  marks centre / right / सूची left — keep it; `.pell-content td` left; indent stays print-only); every MULTILINE `<Input>` / AutocompleteInput /
  item_group multiline cell → TextInput `textAlign: 'justify'` (Android 8+ justificationMode; older = left); LiveStrip sentence justify.
  ⓘ info notes (owner, sample B): InfoBlocksView p / ul / ol items / info-warn box text = textAlign justify (headings, h2 titles, head stay).
  REMOVED again from every TextInput (owner, build 65 bug: Android EditText drew the cursor at the un-justified place in Hindi lines — blinking
  between the wrong letters): typing boxes are left-aligned; the editor WebView, live strip and print keep justify. Never justify a TextInput.
  Option क (owner): a growing (autoGrow) `<Input>` that has a live sentence strip (`aboveBox`) is capped at TYPING_MAX_LINES 4 lines while focused
  (maxHeight + scrollEnabled = capWhileTyping, scrolls inside) so the strip stays ≤ 3 lines above the typing line; on blur it grows again. Item_group
  multiline cells: maxHeight 4 lines while focused. Boxes without a live strip are unchanged.
  Strip follows the cursor (owner's APK 60 screenshot: the box was 4 lines but the strip showed the whole 12-line text and ran off the screen):
  `sentenceSegments(report, cursor)` — a typed part longer than MAX_CUR_SHOW 150 letters shows only a window around the cursor (≈ 3 lines, "…" at the
  cut ends, whole words, the rest of the sentence left out); cursor = selection end ÷ text length from the box's onSelectionChange (LiveSentenceBinding
  `onSelectionChange`, passed by FormatKeyField + the Case / Court / Sewa wrappers + ItemTextCell; Input prop `onSelectionChange`). Test in test_live_sentence.ts.
- Full-screen editor content pushes (owner: first word typed twice, "नकलचिकनकलचिक लिखा"): the WebView starts with the CURRENT text
  (`openHtml`, computed when the modal opens — not the first-mount `initialHtml`), and every setContentHTML goes through `pushContent`, which
  skips it when the words equal what the WebView already shows (`webHtmlRef`; same text in other tags never re-sent — a reset while the
  Hindi keyboard is composing makes it type the word again). Release builds keep no console log (log viewer empty).
- Full-screen editor (DocumentEditor FullScreenModal) keyboard: on Android NO KeyboardAvoidingView resizing (it flickered when the keyboard
  opened / closed — owner) — `useEditorKeyboardPadding` pads by the keyboard height (grow-only while open, 0 on hide) and
  `suspendKeyboardInset()` stops the root KeyboardInsetView re-padding the hidden screen underneath while the editor is open. iOS keeps KAV.
- "प्रारूप चुनें" screens made alike (owner, sample approved — GD / प्रार्थना पत्र / न्यायालय (every mode) / निरोधात्मक): shared
  `components/formats/FormatPickExtras.tsx` — `useFormatPickFilter(list, accent, first?)` (⚙︎ FilterSearchButton as SearchBar `trailing`,
  ActiveFilterChips, FilterSheet; groups / filtering in `src/lib/formatPickFilter.ts`, tests `scripts/test_format_pick_filter.ts`: प्रकार = the format
  types when 2+, or न्यायालय tag mode "<tag> वाले" / "बाकी"; दिखाएँ ⭐ पसंदीदा / 🕘 हाल में उपयोग (newest first); स्रोत System / मेरे बनाए; counts on
  every option) — replaced the GD / न्यायालय chip rows; `FormatPreviewSheet` (👁 on every card, blanks "....", "प्रारूप भरें →" on top = the screen's
  select action). Cards: ⓘ + 👁 everywhere, ⭐ shown only, no ✏️ / 🗑. `FORMAT_LIST_PADDING` = 20 side padding (also the प्रारूप list, was 24).
- न्यायालय add / edit persons = the group person card (owner, sample approved; all 5 types NBW / सम्मन / निचली अदालत जमानत / रिट / अन्य): the old
  PersonCard (plain name / पिता / मोबाइल / पता / टिप्पणी) is gone — `PersonGroupInput` (props `cardBadge` "अभियुक्त" / "अपीलकर्ता", `addLabel`,
  addressOptional) → "पूरे app से सुझाव", सम्बन्ध chips, पता के हिस्से. Rows ↔ cards `cardFromCourtRow` / `courtRowFromCard` (personCard.ts):
  `address` column = full printed address (detail, formats, office sync, people search unchanged), the rest in new column nyayalay_persons.extra_json;
  old rows = 'free' address. updateNyayalayDocument re-inserts kept persons with INSERT OR REPLACE (a plain INSERT hit the soft-deleted row's id).
  Tests in scripts/test_person_card.ts.
  Same form (owner): "कोर्ट का विवरण" (NBW / सम्मन: court name, वाद / अपराध सं0, धाराएं) and `FirSection` (मु0अ0सं0 / वर्ष / थाना) are each ONE
  card (design A: bg-card, border, radius 16, heading inside with ⚖️ / 📄 in #3B82F6); अन्य = "वैकल्पिक" chip and no * (it was never required);
  no separate "अंतिम तिथि" heading; DatePickerField shows dd/mm/yyyy (value stays YYYY-MM-DD).
- न्यायालय प्रकार "मृत्यु आख्या" (owner): DocType `Death_Report` (nyayalayRepo DOC_TYPES after Summons, labels / analytics / reminder category;
  i18n nyayalay.docType.Death_Report, nbw.deathDetails; noticeCards + noticeRepo labels; office taskCore COURT_SUBTYPES). add.tsx: same court card as
  NBW / सम्मन but only कोर्ट का नाम + वाद सं0 + व्यक्ति required (अपराध सं0 / धाराएं "वैकल्पिक" labels), person section "जिसकी मृत्यु आख्या माँगी गई",
  badge "व्यक्ति". Detail = सम्मन's compact card + report workflow; report "प्रारूप से जोड़ें" → select-format tag=Death_Report ("मृत्यु आख्या वाले").
  Alerts like NBW (deadlineAlerts has no per-type rule except High Court).
- न्यायालय HC जमानत चेकलिस्ट (owner's bug, there since the MeDo export): add/edit saved it only in nyayalay_documents.checklist_json while the
  detail reads nyayalay_checklist_items (never written → "0/0"). Now create / update call `writeChecklistRows` (same id → update, new → insert,
  gone → soft-delete; null JSON = no checklist), `getNyayalayDocWithDetails` writes the rows once from checklist_json for older papers (ticks kept);
  detail hides the checklist when the paper has none.
- न्यायालय उच्च न्यायालय cards "प्रारूप से वादी सूचना / DCRB रिपोर्ट जोड़ें" (owner, option ख): no format_type "वादी सूचना" / "DCRB रिपोर्ट" exists, so
  they listed only the 5 Nyayalay formats. select-format `FORMAT_TYPE_FIRST` → their own formats first (ids sys-fmt-notice-suchna-vadi /
  sys-fmt-dcrb-criminal-history via `getPublishedFormatsByIds`, + tags "वादी सूचना" / "DCRB", + the exact type), then Nyayalay; ⚙︎ प्रकार
  "वादी सूचना वाले" / "DCRB वाले" / बाकी.
- Search lists tap once (owner: "सर्च करके select दो स्टेप में"): every FlatList / ScrollView / SectionList on the 19 screens with a SearchBar has
  `keyboardShouldPersistTaps="handled"` (like home) — without it the first tap only closed the keyboard. New list screens with a search box: add it.
- Horizontal chip row INSIDE a pressable card (FormatCard tags): on Android the card took the drag and the row never slid (owner) — put
  the chips in their own Pressable (same onPress) inside the horizontal ScrollView; all tags shown (no slice).
- AppHeader is white (its `variant="navy"` is ignored): header buttons use `HeaderIconBtn` (theme colour) — white icons on a
  '#ffffff18' tile were invisible (owner: प्रार्थना पत्र detail ✏️; also हल्का 🔍, ज्ञानकोष manager +).
- Pressable `style={({ pressed }) => …}` (function form) was ignored on the phone (सूचनाएँ card lost background, border and
  row layout, build 24) — use a plain style object (pressed look via onPressIn/onPressOut state) in new code.
- ✕ / 📋 in name, father / husband name and address boxes (owner): `useClearCopy` (`components/common/ClearCopyTools.tsx`; icons only
  when filled; clear → "मिटाया गया · वापस लाएँ" 5 s; copy → "कॉपी हुआ"). AutocompleteInput turns it on by default for FIELD_KEYS
  person_name / father_husband_name / address (person + accused group cards); `<Input clearCopy>` in प्रार्थना पत्र add and मुकदमा add-fir.
  Every typed format box too (owner): FormatKeyInput text/multiline → `clearCopy`, item_group text cells → `ItemTextCell` (ItemGroupInput).
- Multi-line box look (owner, sample approved — "बटन नीचे ही रखो"): in `<Input>` a MULTILINE box with clearCopy puts ✕ / 📋 UNDER the box as a small
  right-aligned row "⧉ कॉपी · ✕ मिटाएँ" (`useClearCopy` → `bar`, ClearCopyTools.tsx) — beside the text they took a full-height column (text ~¾ width,
  the NK चालानी विवरण 22 lines instead of ~16); one-line boxes keep them inside. Focus border = THEME primary green (was the black / white foreground),
  every Input. Android, APP-WIDE (owner): `src/lib/keyboardBlur.ts` (`startKeyboardBlur`, started in index.ts) — `keyboardDidHide` blurs whatever TextInput is
  focused (TextInput.State) — back closed the keyboard but the box stayed focused, and RN ScrollView only blurs on an outside tap while a keyboard is open
  (`_keyboardIsDismissible`). WebView editors are not TextInputs (untouched). `nkParagraph` writes no-break space + "।" (a line never starts with "।" in the box;
  print tidyFlow turns it back into a space).
- FIR वादी = one person card (owner, phase 1 of "FIR data fills every format"): `PersonGroupInput single` on mukadma/add-fir and the FIR
  details edit tab; FIR columns complainant_name / _relation / _father / _gender / _age / _jati / _mobile / _address (+ separate alt mobile);
  new columns via _ensureColumn (firs.complainant_father / _relation / _gender). Convert with `src/lib/firComplainant.ts`
  (`complainantToGroup` / `groupToComplainant`; old "+91…" mobiles → 10 digits; tests `scripts/test_fir_complainant.ts`).
  Phase 2 done: `src/lib/firFill.ts` (`firFillValue`, pure; tests `scripts/test_fir_fill.ts`) = the "@FIR.<field>" values used by
  contextDefaultResolver (FIR + accused loaded once): complainant_name/_father/_relation/_gender/_age/_age_years/_mobile/_address/_full,
  complainant_vadi (वादी/वादिनी), _peedit, _majroob_vadi, _mahila, _doctor_row (item_group row), fir_date / occurrence_date (dd.mm.yyyy),
  accused_rows (item_group JSON; FIR accused have no father/gender → blank, templates use `{?father|{rel} {father} |}`), accused1_name/_mobile.
  Fallback: `"@FIR.complainant_relation|पुत्री"` (used when empty / no FIR; screens without FIR context use `literalDefault`). Connected:
  183 बयान, मेडिकल अवलोकन, डॉक्टर बयान, अभियुक्त बयान, निरीक्षण घटना स्थल, 35(3) नोटिस (seed_version +1).
  Phase 3 done: FIR अभियुक्त like the वादी card — fir_accused columns father / relation / gender (_ensureColumn), shared UI
  (was `AccusedIdentityFields.tsx` — now the group card, see "मुकदमा अभियुक्त = group card" below) on add-fir and the FIR details tab (details tab now
  edits accused + "+ अभियुक्त जोड़ें"; saved with the FIR). More @FIR fields: fir_datetime, occurrence_datetime, complainant_with_role
  ("वादिनी रेनू पत्नी धीरज"), accused1_* (name/father/relation/gender/address/age/mobile/full/abhiyukt/mahila), accused_names
  ("क, ख व ग"), accused_count / _co_count (01), accused_abhiyukt / accused_number, accused_cards (PersonGroupInput JSON),
  accused_group (AccusedGroupInput JSON, status नामजद). Markers set in 22 formats (all FIRNo / Sections keys, 170 मुकदमा वादी + अभियुक्त,
  न्यायिक अभिरक्षा / DCRB / GD dakhila + avmukt accused, बेल नोटिस अभियुक्त, वाहन फ्लैग TheftPlace…; an old literal default kept as fallback).
  `mergeContextDefaults` (empty FIR value never wipes a default card). "मुकदमा चुनें": `components/formats/FirPickBanner.tsx` (look = owner's design: app-green card, green round badge with lucide
  Scale → Check once picked, big मु0अ0सं0 + "धारा · वादी …", green "चुनें" / outlined "बदलें"; colours PICK_LIGHT / PICK_DARK, dark title white — no gold) on
  formats/fill (no firId), nyayalay + prarthna-patra fill-format when `hasFirMarkers`; pick → `applyPickedFir` fills only untouched
  fields (empty / opening value / last pick). Tests in `scripts/test_*.ts` must treat "@…" defaults as empty.
  The banner shows only while a FIR-marked / person box is VISIBLE (`hasFirMarkers(dynamicKeys.filter(isKeyVisible))`) or a मुकदमा is already
  picked (owner: रवानगी "क्षेत्र" needs none) — formats/fill, nyayalay + prarthna-patra fill-format.
  "मुकदमे से वादी / अभियुक्त भरें" (owner, चरण 1 of "person details = group fields"; look = design B: full-width dashed green strip with a
  lucide Users icon, own line under the label row (label + ⓘ + count), light #ECFDF3/#15803D, dark #163322/#4ADE80): `components/formats/FirPeopleButton.tsx` on every PersonGroupInput /
  AccusedGroupInput / person item_group (`isPersonItemGroup` = has a "name" column) — sheet lists the form's मुकदमा people (`src/lib/firPeople.ts`
  `firPeople`: वादी + named अभियुक्त; tests `scripts/test_fir_people.ts`), multi-tick → `insertIntoGroup` (blank opening card/row replaced, no
  duplicates) with `toCard` / `toItemRow`; no मुकदमा yet → the sheet asks for one and passes it to the form (`onPickFir` = the screen's
  "मुकदमा चुनें" handler `pickFir`). Shown only inside `FirPeopleContext` (formats/fill, nyayalay + prarthna-patra fill-format, केस डायरी
  FormatFillPanel with its firId) — never on FIR add/details. Owner (ख): group fields with a person marker (accused_cards / _group / _rows,
  complainant_doctor_row …) are NOT auto-filled any more (`skipPersonMarker` in resolveContextDefaults; loose text boxes keep their markers until
  चरण 3 turns them into groups). "मुकदमा चुनें" banner also shows for formats with person/accused groups. Next: चरण 2 GD fill + चरण 3 convert loose
  person boxes (32 formats) to groups, batch by batch with samples. चरण 2 = already there (GD opens formats/fill; 7 of 8 GD formats show
  the box). चरण 3 started: वापसी उ0नि0 (seed_version 12; v11 in docs/format-backups/gd_wapsi_v11_before_person_cards.json) — h2/h6/h7/h8/h9Names are
  person_group, the hNNafar dropdowns are gone: `{{hNNames#cnt}}` (01 नफर), `{{hNNames#n|अभियुक्त|अभियुक्तगण}}`, `{{hNNames#inline}}`.
  formats/fill + prarthna fill-format: an invalid group blocks generating only while it is visible (showIf).
  Batch 1 done (owner): वापसी (v13, token `#prose` = #inline but one person without "1."), तस्करा पूछताछ/सुपुर्दगी (v5: Applicant + Receiver cards,
  Receiver `addressOptional`), फर्द पीड़िता (v3: Victim card, `{{Victim#prose}}` / `{{Victim#name}}`), 183 बयान (v5: Victim + RecvCard), मेडिकल अवलोकन
  (v4: p1Card…p3Card). Template text kept where the grammar hangs on the old keys: person_group option `expand` (`{"VName":"name","Rel":"relationType",
  "VAge":"age|वर्ष","X":"#2:name"}`) fills them from the card in deriveFormatValues (formatDerived.ts). Option `addressOptional` (PersonGroupInput prop,
  passed by formats/fill, prarthna fill-format and the केस डायरी panel — which now renders person_group keys too). Token `{{Key#name}}` = names only
  ("क व ख"). Backups in docs/format-backups/*_before_person_card(s).json. Tests `scripts/test_person_cards.ts`.
  Batch 2 done: बेल नोटिस (v5 AccCard), 35(3) नोटिस (v6 AccCard; address = full card address "निवासी {{AccAddr}}", AccVillage/PS/District gone),
  पंचायतनामा/PM अवलोकन (v2 DCard), फार्म 33 (v3 DCard incl. caste; DThana/DDistrict gone, full address; age `{{if:Age|…}}`), PM रिपोर्ट पत्र
  (v6 `{{DeadCard#prose}}`). Option `"single": true` = one card only (all 4 fill screens). expand spec `"relationType||पुत्र"` = fallback when the
  card leaves it empty; expand runs before item_group `copy` (DName into पंच rows). न्यायालय fill-format now renders person / accused cards
  (before: plain text box). Backup docs/format-backups/batch2_before_person_cards.json.
- मुकदमा अभियुक्त = group card (owner, sample approved): add-fir + FIR details tab use `PersonGroupInput` (hideLabel, cardBadge "अभियुक्त",
  addLabel "+ अभियुक्त जोड़ें", addressOptional) like the वादी; card-bottom slot `renderCardExtra` → `components/fir/AccusedStatusFields.tsx`
  "⚖️ अभियुक्त की स्थिति" (जमानत chips + while जेल में रिमांड नंबर / तारीख / अगली रिमांड, THEME colours; values ride on the card as bailStatus /
  remandNumber / dateOfRemand / nextRemandDate). Rows ↔ cards `cardFromFirAccused` / `firAccusedFromCard` / `accusedCardHasData` (personCard.ts;
  tests in scripts/test_person_card.ts): `address` = full printed address ('' when only the prefilled थाना / जनपद), parts + ई-मेल / पहचान /
  टिप्पणी in new column fir_accused.extra_json; old typed address = 'free'; old empty address = new parts. Details tab: saved cards have no ✕
  (`canRemoveEntry`, as before), a saved row is updated only when its columns changed. Unknown (अज्ञात) accused unchanged.
  PersonGroupInput props `renderCardExtra`, `canRemoveEntry`, `newEntryExtra`. No remand reminder is created (the old "Reminder set" text claimed one).
- Group person card v2 (owner, PersonGroupInput — every format, FIR वादी, प्रार्थना पत्र): rules `src/lib/personCard.ts` (pure; tests
  `scripts/test_person_card.ts`). सम्बन्ध chips पुत्र / पुत्री / पत्नी / ट्रांसजेंडर (sub-chips संतान / अभिभावक-गुरु) / दत्तक (sub-chips पुत्र / पुत्री);
  relationType = the PRINT word ("सोनम गुरु रेखा", "रामू दत्तक पुत्र श्याम लाल"; `KNOWN_RELATIONS` in templateEngine `_resolveConnector`).
  NO लिंग buttons: gender from the सम्बन्ध (`genderOfRelation`; empty relation → old gender kept); ट्रांसजेंडर = स्त्रीलिंग grammar (`isFeminine`, also in
  formatDerived / firPeople / firFill). पता = मकान नं0 / मोहल्ला + ग्राम / मजरा (ग्राम / कस्बा chip, हल्का village suggestions) + थाना + जनपद (new cards
  prefilled from सेटिंग via `setPersonCardDefaults` in WorkspaceProvider) → `fullAddress = composeAddress(…)` so formats need no change; preview "📍 …";
  old cards (one typed address) = addrMode 'free', print as typed; a card with only the prefilled थाना / जनपद counts as blank (firPeople isBlank,
  firComplainant address ''). "＋ और जानकारी" (open when filled): altMobile, idType + idNumber, email, remarks. प्रार्थना पत्र add/edit now uses two
  PersonGroupInput (role avedak / vipakshi, addressOptional); rows ↔ cards via `cardFromPPRow` / `ppRowFromCard` (columns full_address = मकान,
  village, police_station, district; new column extra_json = email / पहचान / टिप्पणी of आवेदक).
  Office app too (owner): ui2 `PersonCards` = the same card in navy (`OfficePersonCard`, rules from personCard.ts; no हल्का suggestions — office
  has no SQLite); new cards get थाना / जनपद from me.thana (`newOfficePerson`, `fillPersonDefaults` in send.tsx). TaskPerson carries the extra fields
  (address = composed full address, so old phones still work); officerSyncCore `toCard` + `ppRowFromCard` → PP columns (old कागज़ = free address).
- "पूरे app से सुझाव" + व्यक्ति रजिस्टर (owner, sample approved; step 1 of 2): typing 2+ letters in the NAME box of any person card
  (PersonGroupInput — every format, FIR वादी on add-fir / details, प्रार्थना पत्र add — and AccusedGroupInput) shows up to 5 people from the
  whole app: `src/lib/db/peopleRegistryRepo.ts` `searchPeople` reads at search time (no extra table) मुकदमा वादी + अभियुक्त, प्रार्थना पत्र
  आवेदक + विपक्षी, न्यायालय persons, हल्का persons, and person cards inside निरोधात्मक / हाल के कार्य values_json (each source in its own
  try); rules `src/lib/peopleRegistry.ts` (pure; tests `scripts/test_people_registry.ts`): same person = same 10-digit mobile, else name +
  father + village normalised (`mergePeople`), `rankPeople` (every word, starts-with first, more places, newest), `applyHitToCard`
  (parts address when the village is known). UI `components/common/PeopleSuggest.tsx`: list under the name box (source chips per module
  colour, "+n जगह" → sheet "card में भरें"), tap = that card only (`onReplace`), strip "✓ … से भरा · हटाएँ" (undo = card as before). The old
  "typed before" name list is off on these name boxes (`disableSuggestions`; AutocompleteInput got `onFocus`). The केस डायरी कार्यवाही panel
  uses the same PersonGroupInput, so it shows the list too. REMOVED now (owner, option क): the "मुकदमा चुनें" strip (FirPickBanner.tsx deleted; formats/fill,
  PP + न्यायालय fill-format) and the "मुकदमे से वादी / अभियुक्त भरें" button on every Person / Accused / item_group card (FirPeopleButton no longer
  rendered; FirPeopleContext providers + firPeople.ts left in place, unused by the UI). A format opened from a मुकदमा (firId / केस डायरी) still
  fills its @FIR boxes by itself; opened directly, the officer uses the name / मु0अ0सं0 suggestions.
  Step 2: मु0अ0सं0 / धारा boxes (format keys whose default is @FIR.fir_number / @FIR.section, 34 + 30 in the seed) → `FormatCaseInput` in
  input.tsx + `components/common/CaseSuggest.tsx`: typing lists cases (`searchCases`: मुकदमे fir_number / section, then न्यायालय fir_number+year /
  apradh_sankhya / applicable_sections; SQL loose → every typed word re-checked in JS; one hit per मु0अ0सं0 + धारा; a box already holding that
  case shows none); a tap fills BOTH boxes (partner key found via allKeys, `KeyDefForRender.default_value`), nothing else
  — except a मुकदमा-module hit (owner's bug: "मुकदमा दर्ज की तारीख नहीं भरती"): CaseHit.firId → FormatCaseInput calls FirPeopleContext.onPickFir(getFIRById)
  = the screen's `pickFir` (applyPickedFir on the LATEST values via setValues(prev => …)) → दर्ज / घटना तारीख, रो0आम रपट नं0 / समय … fill the untouched
  boxes too (35(3) / 179 FirDate, स्टेटस रिपोर्ट FirDate / IncDate). न्यायालय कागज़ hits = only the two boxes. Not when the form already has a मुकदमा (firId param).
- न्यायालय के नाम — सुझाव (owner, sample approved; तरीका ख): `src/lib/courtNames.ts` (pure; tests `scripts/test_court_names.ts`) = owner's 24
  courts `COURT_NAMES` + `matchCourtNames` (every typed word, English too: cjm → CJM / ACJM / Special CJM; own names first; max 6) + `addCustomCourt`
  (max 30, list names / < 4 letters skipped); own names on the phone `src/lib/courtNameStore.ts` (localStorage `investsuite:court_names_custom`,
  `rememberCourtName`, `rememberCourtNamesForFormat` — called from saveReportRecord, so every fill screen incl. the केस डायरी panel remembers without
  touching it). UI `components/common/CourtSuggest.tsx` (list under the box while focused, 🕘 "आपका जोड़ा", highlight). Only on: format keys with
  `{"court": true}` (`FormatCourtInput` in input.tsx) = vehicle-release / nyayik-abhiraksha / bayan-183 CourtName, रवानगी WCourt, notice-suchna
  CourtOther (seed_version +1; backup docs/format-backups/court_names_before_suggest.json), and न्यायालय add/edit "न्यायालय का नाम" (NBW / सम्मन;
  remembered on save). NOT DCRB HighCourtBench (it is a High Court bench, "… के {{HighCourtBench}} पीठ"). tidyRepeats "श्रीमान श्रीमान" → "श्रीमान"
  ("न्यायालय श्रीमान {{CourtName}}" + a picked "श्रीमान …").
- "सेवा में" — सुझाव (owner, sample of all 6 approved): `src/lib/sewaNames.ts` `SEWA_NAMES` = owner's 90 officers / offices as sent (incl.
  "श्रीमान पुलिस अधीक्षक, रायबरेली" and both "जिला प्रोबेशन अधिकारी" spellings) + `matchSewaNames` / `addCustomSewa` (shared `matchNames` /
  `addCustomName` in courtNames.ts) — a list apart from the न्यायालय one. Keys `{"sewa": true}` → `FormatSewaInput` (input.tsx): suggestions for the
  LINE being typed (`changedLineIndex`), a pick replaces only that line (`replaceLine`) so "सर्किल … जनपद …" lines stay. 6 boxes: सामान्य पत्र
  Addressee, FIR संस्तुति Addressee, RTO DL/RC Addressee, मेडिकल प्रपत्र Hospital, स्टेटस रिपोर्ट ToAddr, PP जांच आख्या ToOther (seed_version +1; backup
  docs/format-backups/sewa_me_before_suggest.json). Own names: courtNameStore `getCustomNames('sewa')` / `rememberName` (key investsuite:sewa_names_custom;
  saveReportRecord remembers the box's FIRST line). CourtSuggest `kind="sewa"` (📮 header). Tests in scripts/test_court_names.ts.
- FIR रो0आम (GD) रपट (owner): boxes "रो0आम रपट संख्या" (number) + "रपट का समय" (time) in a row under सूचना की तारीख / समय on add-fir and the
  FIR details tab; columns firs.roaam_no / roaam_time (_ensureColumn), FIRInput + create/update. Linked: @FIR.roaam_no / roaam_time fill the
  35(3) / 179 notices' RoNo / RoTime.
- केस डायरी date/time (owner): `src/lib/caseDiaryTime.ts` (pure; tests `scripts/test_case_diary_time.ts`) — the FIRST diary opens with the FIR
  सूचना की तारीख (`newDiaryDefaultDate`; add-case-diary + the karyvahi quick "नई डायरी"), hint under the date; on that date the
  start time (or end time when no start) must not be before the FIR time_of_information (`checkDiaryTime`, in add-case-diary save; end
  before start is allowed — past midnight).
- FIR कार्यवाही tab (`(tabs)/karyvahi.tsx`): the "सामान्य कार्यवाही | केस डायरी की कार्यवाही (n)" switch is NOT in the header any more (owner) —
  a full-width segmented control (14px, py-2.5, white active pill) right under the plain AppHeader, outside the list so it always stays visible.
- FIR Case Diary tab header (`(tabs)/case-diary.tsx`): Export All / Add Diary are 38px icon-only buttons (green ⬇ / indigo +, labels in
  accessibilityLabel) — the text pills cut the tab title (owner).
  Diary card title = ONE bold line "केस डायरी क्र. 03" (owner, sample approved; was a small "केस डायरी" label line above "क्र. 03"), date under it.
- केस डायरी कार्यवाही screen (`add-case-diary-karyvahi.tsx`): ✕ on an entry (collapsed card or open form) → `askRemoveEntry`: empty entry removed at once,
  a filled one only after the "प्रविष्टि हटाएँ?" dialog (रद्द करें / हाँ, हटाएँ) — owner.
  Entry editors there and in edit-case-diary-entry pass `DocumentEditor noIndent` → print preview without the first-line paragraph indent
  (owner; other modules keep the indent).
- केस डायरी Word export + A4 प्रीव्यू = owner's "पर्चा" layout (sample docx 297/2025): `src/lib/caseDiaryParcha.ts` (pure; tests
  `scripts/test_case_diary_parcha.ts`) — per diary: yellow "पर्चा नं0 NN दिनाँक dd.mm.yyyy समय HH.MM से HH.MM बजे तक", "कार्यवाही- <names>"
  (पर्चा 01 adds मुकदमा साराशं, विवेचना ग्रहण), "दौरा- <places व …> ।" (none → थाना कार्यालय), blank, red "मुकदमा साराशः- " + the FIR's
  मुकदमा सारांश box exactly as typed (owner: the app builds nothing; empty box → no line and no "मुकदमा साराशं" in कार्यवाही-; old
  auto "मुकदमा सारांश:" narrative entries are skipped; new diaries no longer get that entry — nor the automatic opening line
  entry; old ones are skipped only when left exactly as the app wrote them, `isAutoOpening`); NOW (owner, again): a new diary starts with two narrative entries — `SARANSH_LABEL` "मुकदमा सारांश" (FIR box as typed,
  only when filled) + `OPENING_LABEL` "प्रारम्भिक पंक्ति" (`openingLine(no, prev)`), editable/removable; a diary that has them prints them
  (where they stand, red "मुकदमा साराशः- ", no 1.5 gap, not counted) instead of its own lines; diaries without them keep the auto lines; on those two entries the format button is locked (no ✕, no picker — `lockedLabel`; the name is how the पर्चा finds them), opening para
  (01: "…मुझ उ0नि0 को आवंटित…"; later: "…पर्चा नं0 0n दिनाँक … को किता कर सेवा मे प्रेषित किया जा चुका है…"), each entry "<red name>.......... text",
  NO closing line (owner removed it — the Narrative format `sys-fmt-cd-parcha-end` "पर्चा अंत" has it; seed_version 2: "तत्पश्चात मौके से रवाना होकर…"). No signature (owner), colours kept (owner).
  1.5 lines of space between two कार्यवाही / नैरेटिव entries (owner; para `gapBefore` → Word: empty Kokila para at 1.5 spacing, A4:
  margin-top 46.5px; A4 sheets cut after the last whole line of each paragraph so a gap never splits a line).
  Word: `caseDiaryParchaDocx.ts` (Kokila 18pt, justified, single spacing, 1 inch margins, all diaries in one flow); data via
  `loadParchaParas(firId, diaryId?)` in caseDiaryExport.ts. A4 button in view-case-diary → `CaseDiaryA4Preview` with `parchaHtml` (31px lines,
  sheets cut on line boundaries, "पृष्ठ n / N").
- Architecture audit (owner, 30/11/2026, read-only; report artifact https://claude.ai/artifact/NtFEcTr7BAC4Xhg46N9YvE): 8-step plan done one step at a
  time with a sample each. Step 1 done: 13 missing i18n keys added in hi.json + en.json (knowledge.detail.aiExplainTitle / aiRegenerate /
  aiGeneralError / aiNoInternet — the AI "आसान भाषा में समझें" card showed "Ai Explain Title"; search.recent / clearRecent / removeRecent /
  suggestions / didYouMean / didYouMeanEnd, home.searchSeeAll, checklists.goBack, knowledge.otherResults — English UI showed Hindi). Files keep
  their hand-made formatting (lines inserted, nothing reformatted).
  Step 2 done (owner, sample approved): backup = ONE stored (uncompressed) .zip "InvestSuite-backup-YYYY-MM-DD-HHMM.zip" = info.json (BackupInfo:
  docDir, counts) + investsuite.db (WAL checkpointed) + attachments/<file> (the whole documents/attachments folder: PP / न्यायालय कागज़, कार्यवाही
  evidence, हल्का photos, ज्ञानकोष notes, office files). `src/lib/backupZip.ts` (new expo-file-system File / Directory / Paths API, FileHandle
  read / write in 256 KB pieces — each file read twice: CRC first, then copy, so headers carry real sizes, no seeking; free-space check
  `neededSpace`, < 4 GB, old cached backups cleared) + pure `src/lib/backupZipCore.ts` (CRC-32, ZIP records, `entryKind` = only db / info /
  attachments/<name> accepted, no "../"). Restore: old bare .db = as before (data only, message says photos were not in it); .zip = unpacked into
  cache/investsuite-restore with every CRC checked BEFORE the live data is touched (damaged / foreign → BackupError, nothing changed), then DB
  swapped (WAL / SHM dropped), files copied into attachments/ (this phone's other files kept), DB reopened, `rewriteStoredFilePaths(oldDocDir,
  newDocDir)` (`src/lib/db/backupRepo.ts`: REPLACE in every TEXT column of every table, only when the folders differ). Screen data-backup.tsx:
  "संलग्न फ़ोटो / PDF: n फ़ाइलें · size — बैकअप में शामिल", progress "n / m" + bar (`BackupProgress`), "बैकअप बनने तक ऐप बंद न करें।", Hindi errors
  settings.backup.err_* / errNoSpace. Tests scripts/test_backup_zip.ts (real createBackupZip / restoreBackup on temp folders via scripts/mocks/*,
  zip checked with Python zipfile, path switch on node:sqlite). Not yet in the backup: AsyncStorage / localStorage settings.
  Step 3 done (owner, sample approved): shared checks `src/lib/validation.ts` (pure; tests scripts/test_validation.ts compare against the old rules):
  `cleanMobileInput` (mobile box while typing / pasting: Hindi digits ०–९ → 0–9, a pasted "+91 98765 43210" / "098765 43210" loses the prefix — the
  old `replace(/\D/g,'').slice(0,10)` turned it into the WRONG number 9198765432 —, max 10), `normalizeMobile` (= office cleanMobile), `mobileProblem`
  ('short' / 'start' / null — same numbers accepted as before), `isValidAge` / `isValidEmail` (old rules), `isBlank`, `isValidIsoDate`, `isNotFutureDate`.
  Used by PersonGroupInput (mobile + दूसरा मोबाइल), AccusedGroupInput, office officeCore.cleanMobile + ui2 दूसरा मोबाइल. Messages group.validation.mobileShort
  "मोबाइल नंबर में 10 अंक चाहिए — अभी {{n}} हैं" / mobileStart "मोबाइल नंबर 6, 7, 8 या 9 से शुरू होता है" (mobileInvalid kept). Other forms (add-fir alt
  mobile, PP add, हल्का …) move to it when their screen is worked on.
  Step 4 done (owner, sample approved, all 7 at once): ONE date box `components/common/DateField.tsx` (look = FormatKeyDateInput / Input: border, card
  colour, radius 12, 📅 left, dd/mm/yyyy via formatDateValue, "तारीख चुनें" when empty, ✕ when `clearable`, red border + line for `error`, muted
  `helperText`, optional `label` with red *, `pickerTitle` / `pickerDefault` / `accentColor` for the shared DatePickerModal; value stays YYYY-MM-DD).
  Replaced the 7 local boxes — each screen keeps only a thin wrapper with ITS OWN label style (so the date label matches the time / other labels
  beside it): मुकदमा add-fir, add-case-diary, FIR details tab (`DateField` + uppercase Field label; they showed raw "2026-11-30"), प्रार्थना पत्र add
  (`DatePickerField` + FieldLabel, error, helper; empty showed English "Select …"), न्यायालय add (Field label + error), न्यायालय report (uppercase label,
  calendar keeps MODULE_COLOR; showed "30 Nov 2026" + "संपादित करें"), AccusedStatusFields रिमांड dates (now clearable ✕). New date boxes: use DateField.
  Step 5 done (owner, option B): every SHOWN date = 30/11/2026 (with a time "30/11/2026, 16:15", 24-hour) — `src/lib/dateDisplay.ts` (pure;
  tests scripts/test_date_display.ts compare with the old helpers): `isoToDmy(v, sep?, ifNotDate?)`, `dateToDmy(d, sep?)`, `tsToDmy(seconds)`,
  `tsToDmyTime(seconds)`. The 32 one-screen helpers now call it (screens keep their local names via `import { x as oldName }`); "30 Nov 2026"
  is gone from GD, निरोधात्मक (card + date filter chip, full 30/11/2026), ज्ञानकोष, प्रारूप card, मुकदमा list, केस डायरी, कार्यवाही detail, both
  managers and the DocumentEditor print footer. Printed "30.11.2026" (@FIR dates, केस डायरी alert) unchanged. Home's English hero date untouched.
  test_fir_fill / test_case_diary_gap / test_office_tasks now register the ".ts" resolve hook (their src files import dateDisplay).
  New screens: show dates with dateDisplay, never toLocaleDateString.
  Missed in step 5 (owner's screenshot, APK 52: केस डायरी card "2026-11-12"): stored dates printed RAW (no helper, so the helper hunt never saw
  them) — now `isoToDmy`: केस डायरी card + view-case-diary title / heading + karyvahi tab latest diary + Add Entry meta line, add-case-diary
  date errors, pending-actions due date, न्यायालय detail report / अंतिम तिथि, प्रार्थना पत्र detail subtitle + प्राप्ति / अंतिम / निस्तारण rows,
  हल्का religious event date, AI dashboard (diary, offence date) + timeline. Never print a *_date column straight into a Text.
  Step 6 done (owner, no visible change): no screen / component runs SQL itself any more — SOP photos + समझें "याद" counter →
  `src/lib/db/sopMediaRepo.ts` (getStoredSopImageIds / getSopImage / getSopQaKnown / setSopQaKnown; same SQL, callers keep their try / fallback),
  जाँच गाइड counts → knowledgeRepo `getInvestigationGuideCounts`, RealPerfCard → devDiagnosticsRepo `getDbSizeAndKnowledgeTypes`; add-fir's old
  "Q1+Q3 PROBE" debug query after seeding karyvahi removed (ran on every FIR save, only logged). ppPeople's own `genderOfRelation` (knew only
  पुत्र / पुत्री / पत्नी) is now personCard's one rule (re-exported) — an old PP row with empty लिंग and सम्बन्ध दत्तक / संतान / गुरु gets the right
  word. Only `_layout.tsx` (migrations) still calls getDatabase outside src/lib/db. New screens: SQL only in a repo.
  Step 7 (owner, design A — title left + round ✕ right; batch 1 of 3 done): ONE bottom sheet `components/common/AppSheet.tsx` (look = "कैसे भरें":
  card, corners 22, 45 % backdrop, grip, title / subtitle / icon / headerRight + ✕, divider; LIVE NAV_BAR_INSET; `useSheetKeyboard` lifts it above the
  keyboard, shrinks it so the title stays, scrolls the focused box into view; `footer` pinned above the keyboard; `height` fixed (dp or share) /
  `maxHeightRatio`; `scroll={false}` when the child is a FlatList with flex 1). Batch 1 (the buggy ones): ds/BottomSheet is now a thin wrapper on it
  (प्रारूप सूची 👁 + FormatPreviewSheet — used insets.bottom, slid under the 3 buttons), धारा पेज "पुरानी धारा" sheet (no nav inset), FirPickerModal +
  CourtPaperPick (keyboard covered the list), bns-ref row sheet (NAV_BAR_INSET was on the backdrop, not the sheet), FIRSectionAssistant (2 sheets),
  SopChecklistTab note editor (centre popup → sheet, buttons in footer). Batch 2 done (look only): FilterSheet (सब हटाएँ / लागू करें = footer),
  AttachmentsSection (add / hold menu / delete confirm — the last two were fade popups), PeopleSuggest "+n जगह" (buttons = footer), FardTypePickerSheet,
  FardCheckSheet (प्रकार बदलें = headerRight), PhraseLibraryModal (height 0.92, scroll false; its own KeyboardAvoidingView dropped — AppSheet lifts it),
  FIR details "SOP चुनें" (height 0.85, list flex 1). Batch 3 done: FieldHintLink "कैसे भरें" (ⓘ circle = icon, field name = title, "कैसे भरें" =
  subtitle, समझ गया = footer), SentenceFieldInput slot sheet (its own keyboard listener dropped; ठीक है = footer, not for choice slots), FormatInfoSheet
  (blue bar → AppSheet header; 🔍 = headerRight round button; 🔍 open keeps the fixed 90 % height; प्रारूप भरें → = footer; note content keeps the
  blue docx design), TimePickerModal (fade centre-bottom → sheet, scroll false so the wheels keep their own scroll; रद्द / ठीक है = footer), SOP समझें
  "केस चुनें", settings सुरक्षा timeout + रिमाइंडर option sheets. Step 7 complete — not moved on purpose: AI full-screen panels, DocumentEditor /
  A4 previews / LiveSentence full view (full screen), DatePickerModal, CardActionMenu / ⋮ popups, SopChecklistTab centre case picker, office ui2 sheet
  (already right), developer screens. New sheets: use AppSheet.
  AppSheet keyboard fix (owner's bug, APK 52: न्यायालय के लंबित काग़ज़ + ⓘ जानकारी 🔍 — with the keyboard open only the search box was left, the
  list vanished): RN's keyboardDidShow height = ime.bottom − systemBars.bottom (ReactRootView), i.e. WITHOUT the nav bar. The sheet used kb as
  padding INSIDE a height already cut by kb (keyboard taken off twice). Now the outer view is padded by `lift = kb + NAV_BAR_INSET` (sheet sits
  on the keyboard), the sheet's own bottom pad is 8 while the keyboard is up, room = window − lift − top inset − 24. Any other Modal that pads by
  the keyboard height: remember RN's kb leaves the nav bar out (office ui2 BottomSheet / DocumentEditor still use the old way — no reported bug).
  Step 8 (owner; 8क + 8ख done, 8ग left for later): 8क dark-mode colours — App Lock pin-entry / pin-setup drew the title and keys in fixed
  '#111827' / '#F9FAFB' (title nearly invisible, glaring white keys in dark) → `src/lib/pinColors.ts` `usePinColors()` (light = the old colours
  exactly, dark = THEME tokens + lighter navy / blue; StatusBar follows); केस डायरी card "देखें" + divider use THEME in dark. 8ख: every
  `Alert.alert` (25 calls, 11 files: Word / Export failed, report / draft delete, reminder menu + delete failed, कॉपी हुआ, सत्यापित करें, file
  open errors) → `appAlert(title, message?, buttons?)` (`src/lib/appAlert.ts`, same call shape) drawn by `components/common/AppAlertHost.tsx`
  (mounted in root _layout after PortalHost; own Modal so it shows above sheets; card radius 16, THEME colours; 1–2 buttons in a row — cancel
  outline, destructive red, default primary; 3+ = a full-width menu, cancel last; back / outside = cancel; queued). No host (office build) →
  falls back to Alert.alert. New code: appAlert, never Alert.alert. 8ग (2896 hex colours, 220 files with Hindi in code): only when that screen
  is worked on (owner's choice).
- Optimisation pass (owner, no behaviour change): 30 unreferenced files removed (unused rn-reusables `components/ui/*` like card/dialog/
  select/tabs…, ModuleHeader, ScreenHeader, ctx.tsx, formatColors, assertUniqueKeys, withRepoLogger, ConversationMemoryEngine) +
  186 unused import bindings (bundle module list checked identical via source map). Kept on purpose: `*Types.ts` (type-only), the
  @rn-primitives / react-native-ui-datepicker / @sentry/react-native deps (pnpm remove re-resolved other versions — needs a separate
  validated build). Indexes knowledge_entries(content_type, source). `src/lib/db/sqlIdent.ts` guards dynamic UPDATE column names
  (हल्का repos); `src/lib/webviewSafety.ts` (`onlyLocalWebViewNav`) on the print / A4 WebViews. Settings → सुरक्षा → "सुरक्षा जाँच"
  (`components/settings/SecurityCheckCard.tsx`, read-only). Per-screen ErrorBoundary on the 3 FIR tabs + knowledge note viewer
  (`<Name>WithBoundary` default exports). `src/lib/perfLog.ts` (first import in index.ts) → Dev options → Performance "Measured (real)"
  (`components/settings/RealPerfCard.tsx`: first screen ms, seed ms, last search ms, DB size, rows by content_type).
- 🧪 टेस्ट डेटा (owner): Developer options → Test Utilities, top card `components/settings/TestDataCard.tsx` → `src/lib/db/testDataRepo.ts`
  `fillTestData({thana, district, officer})` (settings values; made-up Hindi names) creates through the normal repos: 2 GP + मजरा + 6 हल्का
  persons, 6 FIRs (accused, seedFIRKaryvahi, 4 केस डायरी with 2 narrative entries each), 10 प्रार्थना पत्र (every type; overdue / today /
  future; 2 निस्तारित via saveReport), 6 न्यायालय (1 finished), 4 निरोधात्मक (real sys-fmt-bnss126-* format ids, person cards in values_json,
  2 चलानी प्रेषित), 5 GD, 3 reminders (reminderService.saveReminder) — रामपाल पुत्र श्यामलाल (ग्राम अघौरा, 9876500001) is in several modules
  for the "पूरे app से सुझाव" test. Ids kept in app_settings `test_data_ids`; `removeTestData` deletes only those (normal delete functions).
  One set at a time. Checked on the real schema with node:sqlite (48 rows in, all out).
- Speed pass 1 (owner: touch / open delay; every change falls back to the old way on any error):
  module root screens' hardware back → `useGoHome()` (`src/lib/goHome.ts`, pure check `navHome.ts`, tests `scripts/test_go_home.ts`) =
  `router.back()` when the screen below is Home, else the old `router.replace('/(app)/home')` — replace used to stack a NEW Home on every
  back (old ones stayed mounted, app got slower the longer it ran). NEVER `router.replace` to Home from a screen that was pushed from Home.
  Home calls `loadDashboardData({ home: true })` (skips the whole ज्ञानकोष table — read twice before — and हल्का; AI tools still call it
  without options). 🔔 count = `loadNoticeBadgeCount()` (noticeRepo; cached until SQLite total_changes / data_version or the minute changes;
  calls at once share one run) in AppHeader + Home. Foreground phone-alert resync (`syncAppNotifications` in root _layout) at most every
  10 min or on a new day (repos still resync on their own writes). Dev options → Performance shows "Home data load" / "🔔 count" ms.
  Back-exit (owner): Home's double-back calls `exitResetRef` before `BackHandler.exitApp()` (the JS session survives, so the next open
  is instant) → scroll to top, search + module chips cleared, drawer closed, keyboard down. Home button / app switch keep their place.
- App Lock locks only on app open / back-exit / background timeout; PIN set first.
- OCR scan removed app-wide (owner): the "OCR स्कैन से स्वतः भरें" banners on मुकदमा add-fir, GD add-gd and प्रार्थना पत्र add, and the
  per-card scan button (Supabase ocr-extract-fields) on PersonGroupInput / AccusedGroupInput; OcrScanModal.tsx + ocrService.ts deleted
  (old i18n keys ocr.* / *.ocr* / group.scan.* left unused). Don't add OCR back unless the owner asks.

- ज्ञानकोष new layouts (owner chose all 8 of the sample, applied one by one):
  1 होम (`knowledge/index.tsx`): the count strip + फर्द card + category list → `components/knowledge/KnowledgeHomeParts.tsx`: "🕘 हाल में देखा" chips,
    "📂 विभाग" 2-column gradient tiles (svg at measured size) with the count inside — विधि, निर्णय, SOP, फर्द, परिपत्र, पुलिस प्रारूप, जाँच गाइड, चेकलिस्ट
    (the last two screens were reachable only from search), "⭐ सहेजे गए" (5 + सब देखें). Lists = `src/lib/knowledge/knowledgeVisits.ts` (expo-sqlite
    localStorage investsuite:knowledge_recent / _saved, this phone only; rules `knowledgeVisitsCore.ts`, tests scripts/test_knowledge_visits.ts);
    recorded by `useRecordKnowledgeVisit` in law/[act]/[n], [knowledgeId] (title only) and fard/[code]; `useSavedToggle` for ⭐ buttons. i18n knowledge.homeLayout.*.
    Act colours `ACT_COLOR` in lawLibrary.ts (BNS #1D4ED8, BNSS #0F766E, BSA #B45309 — same as the Act screen).
  2 विधि पुस्तकालय (`knowledge/law/index.tsx`, normal mode; search mode unchanged): `components/knowledge/LawLibraryParts.tsx` — `SectionJumpStrip`
    "# धारा नंबर लिखें" (parseBareSectionNumber → one button per Act that has the section, Enter opens when only one), 3 Act GradientTiles (`big`,
    ACT_GRAD), `SpecialLawList` one card: UPPR / POCSO / महिला कानून / BNS संदर्भ / अन्य अधिनियम (same routes), official note small at the bottom.
    i18n knowledge.lawLayout.*.
  3 Act सूची (`knowledge/law/[act]/index.tsx`): number-range chips सभी / 1–100 / 101–200 … (`sectionRanges` in lawFilter.ts; combines with
    search + ⚙︎ filter) — NOT chapters: the app has no chapter data and India Code / Wikipedia were unreachable from the sandbox, so chapter
    groups wait for a verified list (owner can send it). Each row: `classDots` (BNS only — संज्ञेय/असंज्ञेय + जमानतीय/अजमानतीय from the BNSS
    First Schedule; red strict / green mild / amber mixed) + "📘 विश्लेषण" when the section has a detailed note. Tests in scripts/test_law_filter.ts.
  4 धारा पेज (`knowledge/law/[act]/[n].tsx`): BNS single schedule row → 4 fact boxes सज़ा / संज्ञेय / जमानत / विचारण (replaced the 3 pills; "कई
    उप-धाराएँ" pill unchanged); switch मूल पाठ / सरल / विश्लेषण / निर्णय (only parts the section has; मूल पाठ tab = text + classification + संबंधित,
    the संबंधित / उप-धाराएँ pills switch to it first); bottom bar ⭐ सहेजें (`useSavedToggle` → होम "सहेजे गए") between पिछली and the counter.
  5 SOP सूची (`knowledge/list.tsx`, category SOP only): `components/knowledge/SopListParts.tsx` — `SopListHeader` (visible उप-श्रेणी chips = the ⚙︎
    sheet's sub group, "⏳ जारी हैं" = SOPs with a started, unfinished checklist + amber bar → opens ?tab=checklist; `getSopDoneCounts` in sopChecklistRepo
    = best of general / per-case ticks; `sopsInProgress` in knowledgeVisitsCore; hidden while searching) + `SopQuickButtons` on every SOP card
    (📖 पढ़ें ?tab=details / ✅ चेकलिस्ट / 💡 समझें when hasExplain).
  6 न्यायिक निर्णय (`knowledge/cases.tsx`): कोर्ट = one switch सभी / सुप्रीम कोर्ट / हाईकोर्ट; सत्यापित + विषय chips in one row; card = court
    (HC → its courtName) + year (`caseYear`) + ⚠ अद्यतन badges, ☆/⭐ save, headline, name — citation, law tags as "🔗 BNSS 35" (`isLawTag`), other
    tags plain (3 max); plain style object. Tests in scripts/test_cases.ts.
  7 चेकलिस्ट (`knowledge/checklists/index.tsx`): "🔎 अपराध प्रकार चुनें" grid (3 per row, emoji + name + count; `src/lib/knowledge/crimeTypeGrid.ts`
    crimeTypeCounts / itemsOfCrime / CRIME_EMOJI by crime_taxonomy id; hidden while searching) → that type's items as numbered steps with a line
    (timeline). Item card crime types (owner's bug: raw ids "culpable_homicide:" + "(कोई भी उप-प्रकार)" on 20+ lines; design B approved): "🔗 NN अपराध
    प्रकारों में" + short-name pills (`CRIME_SHORT` / `crimeShortName` in crimeTypeGrid.ts, full name as fallback) in 2 equal columns (width 49%, emoji +
    one-line name), first 6 + "+n और ▾" / "कम दिखाएँ ▴" (`itemCrimePills`), every type → "🌐 सभी अपराध प्रकार"; links unchanged. Tests in test_knowledge_visits.ts.
    NOW (owner, sample of 8 ideas approved): the 30-tile grid is gone → a ▾ dropdown "🔎 अपराध प्रकार: <type> · n" (AppSheet with search, rows
    grouped शरीर सम्बन्धी / महिला व बच्चे / सम्पत्ति / विशेष अधिनियम व अन्य / अन्य — `CRIME_GROUPS`, `groupCrimes`) + priority pills सभी / 🔴 अनिवार्य /
    🟠 परिस्थिति अनुसार / 🔵 सुझाव with counts (filter), both fixed under the search box. A chosen type → phase heads ① प्रारम्भिक कार्यवाही ② विवेचना
    ③ समापन ④ अन्य काम (no phase = old library items, अनिवार्य first) with their own step numbers (`checklistRows`; playbook order = sort_order).
    Card: left strip + badge by priority (red / amber / blue, dark shades), "⚖️ <legal_basis>" chip, "⚠ कब: <condition_note>", description 2 lines +
    "और पढ़ें ▾" (> 80 letters), "📄 प्रारूप भरें · <name>" (`stepFormatOf`: own auto_generate_format_id, else `STEP_FORMATS` by step_code → formats/fill),
    crime pills only while no type is chosen. Rules pure `src/lib/knowledge/checklistView.ts` (tests scripts/test_checklist_view.ts).
    जाँच गाइड home: the 4 section cards = 2×2 tiles + a "अपराध प्रकार से चेकलिस्ट" row. फर्द ज्ञान list unchanged (already this card style).
  8 परिपत्र / पुलिस प्रारूप (`knowledge/list.tsx`): FlatList rows = `GroupRow` (`src/lib/knowledge/knowledgeGroups.ts`): परिपत्र newest first in month
    groups (`circularRows`; date = seed last_updated = the circular's date, user rows → created_at; "तारीख नहीं" last), card line "📅 13 जन0 2013" +
    "नया" (≤ 7 days, `isRecent`); पुलिस प्रारूप grouped by उप-श्रेणी (`withGroupHeads`); other categories one plain row each as before. No "issued by"
    field exists — the उप-श्रेणी chip (DGP Circulars …) on the card shows it.
- परिपत्र गाइड = the base layout for every DGP परिपत्र (owner approved the 70/2013 sample: theme + structure; step 1 = shared screen + 70/2013,
  then the other परिपत्र in batches of 5–7, sample per batch). Data: one JSON per परिपत्र `assets/circular-guides/<entry id>.json` + one line in
  `GUIDES` (`src/lib/circularGuide.ts`: getCircularGuide, guideLawPairs via law_map.json rev, checklist ticks in localStorage
  investsuite:circ_check:<id>); rules `src/lib/circularGuideCore.ts` (parseGuide, guideSections — only sections present, numbered; lawPairs; checklistProgress
  — `optional` item counts only while its switch is on; boldParts "**…**"; tests scripts/test_circular_guide.ts check every file against the seed ids, related ids
  and law_map). Screen `components/knowledge/CircularGuideView.tsx`: compact navy header (#1E293B / dark #0B1220) + 3px amber line, back · short title +
  ⚖️ kicker · ☆ (useSavedToggle), section buttons (scroll to section, follow the scroll); 1 विवरण (k/v + "आज की धाराएँ" chips → law/<act>/<n>), समस्या
  (amber box), निर्देश (numbered, "देखें 73/2013" tag) + related परिपत्र red box (→ that entry), DGP (navy box, bold amber), वाद (case lines + order tabs),
  चेकलिस्ट (ticks, dashed switch, navy status card red / green), footer + "📄 मूल पाठ, मेरा नोट व संलग्न फ़ाइलें" → `[knowledgeId]?view=text` (the old
  CircularDetail). Used from [knowledgeId] when the परिपत्र has a guide. 70/2013 = owner's own notes text as sent (names as in his text).
  Other परिपत्र: `python3 -I scripts/circular_guides/convert.py <ids>` turns the परिपत्र's own app text into a guide (दिनांक / जारीकर्ता / प्रेषित /
  संदर्भ / विषय / संबंधित पद → विवरण, सार → box with problemTitle/problemNav "सार", मुख्य निर्देश → points, पृष्ठभूमि → case.points with nav
  "पृष्ठभूमि", सेल्फ-चेक ☐ → चेकलिस्ट); short title / kicker / laws / related by hand in `scripts/circular_guides/overrides.py`. Owner approves each
  batch with an HTML sample first. Batch 1 done (December 2013): 71, 72, 73 (laws IPC 363/366, related 70), 75, सेवा संबंधी वाद, ललिता कुमारी (CrPC 154).
  Batch 2 done (January–February 2013): 01, 02 (CrPC 170/173/207 → BNSS 190/193/230), अ0शा0 03 (CrPC 160/161/164/164A/53A), अ0शा0 04 (NDPS — no law
  chips: law_map has only IPC/CrPC/IEA), 5, अ0शा0 6.
  Batch 3 done (March–April 2013): अ0शा0 8, सड़क सुरक्षा सप्ताह, महिला अपराध मीडिया, अ0शा0 11 (IPC 82/83), 12 (IPC 363/364/364A), अ0शा0 13 (IPC 326A/
  326B/354/376/509, CrPC 160/161/164/167). convert.py reads सेल्फ-चेक both as "☐ a ☐ b" and as "• a" lines (batches 1–2 unchanged by it).
  Batch 4 done (April–May 2013): 14 (गोवध / PCA — no law chips, not in law_map), अ0शा0 15, 16 (CrPC 161/167), 17, 18 (CrPC 176 → BNSS 196),
  अ0शा0 19 (IPC 509), अ0शा0 20.
  Batch 5 done (January–March 2012): 3, 04, महिला सुरक्षा (सं0 अस्पष्ट), 9, 11, 12, अ0शा0 14, अ0शा0 15 — no law chips (no IPC/CrPC in their text).
  2012 परिपत्र have their own headings (उद्देश्य, लागू शर्तें, समय-सीमाएँ, टैब 1 …): convert.py `blocks()` keeps each as a part — its points go into
  निर्देश in text order, the first carrying `h` (GuidePoint.h → sub-heading with an amber bar in CircularGuideView); हस्ताक्षरकर्ता / प्रकार → विवरण
  rows (प्रतिलिपि left out); सेल्फ-चेक heading may carry "(हाँ/नहीं)". Batches 1–4 regenerate byte-identical with it.
- Law "विस्तृत विश्लेषण" owner notes (owner, BNSS 35 first): `src/lib/law/lawNotes.ts` (NOTES "<ACT>-<n>" → assets/law-notes/<ACT>-<n>.json,
  `getLawNote`) — when a section has a note, `DetailedAnalysisCard note={…}` shows it INSTEAD of the generated explain_*.json accordions (same card
  header / badge). Blocks = formatInfo blocks + h2 / check (☐) / head.lines / n-column tables, drawn by the shared
  `components/common/InfoBlocksView.tsx` (also used by FormatInfoSheet). Docx → JSON: `python3 -I scripts/docx_to_info_blocks.py <docx> <out.json>`
  (text as is; Heading 1 → h, Heading 2 → h2, List Bullet/Number → ul/ol, "☐" lines → check, 1×1 table → box, others → table). Tests
  `scripts/test_law_notes.ts`.
  BNSS 194 (owner): note = owner's 194/195 study notes from photos (docs/photo-texts/notes.md → `python3 -I scripts/md_to_info_blocks.py
  docs/photo-texts/notes.md assets/law-notes/BNSS-194.json`; Claude's "(…)" notes and photo headers dropped), `keep: ['mist','ex']` → the card
  still shows the generated "आम गलतियाँ" + "उदाहरण" accordions under the note (DetailedAnalysisCard `old(key)`). New blocks: tag, card (nested
  blocks), img (`NOTE_IMAGES` in lawNotes.ts, cropped flow charts assets/law-notes/img/bnss194-flow.jpg), check `interactive` + title →
  tickable checklist (n/17, bar, रीसेट करें; session-only like आवश्यक तत्व).

## InvestSuite कार्यालय (second app, same repo — owner)
- Plan / owner's words: `docs/office-app/` (README, PLAN-karyalay.md, SETUP-supabase.md). Supabase = owner's project
  `pmezkxwkehjbyzxomlre` (publishable key in `src/office/config.ts`; NEVER the secret key / DB password). SQL: `docs/office-app/sql/001_init.sql`
  (also as 001_part1..4 for the phone), `002_check.sql`, `003_claim_for_app.sql` (claim_member_for: office app takes only CM/HM codes, InvestSuite
  only officer codes; a wrong-app code is not used up). Local test on a throw-away Postgres with Supabase stubs: `bash scripts/office/test_sql.sh`
  (RLS scenarios in scripts/office/test_rls.sql). Owner ran 001 + 002 + 003 + 004 (all ठीक) on 16/11/2026.
  Build 38 (office) works on the owner's phone: थाना + CM + 2 officers created, rows seen in Supabase.
- Variant: `APP_VARIANT=office` (app.config.ts → name "InvestSuite कार्यालय", package `<id>.karyalay`, scheme investsuitekaryalay) +
  `EXPO_PUBLIC_APP_VARIANT=office` (JS: `IS_OFFICE`) — CI workflow input `variant` (investsuite | office → InvestSuite-Karyalay.apk).
  Root `_layout.tsx` default export = `IS_OFFICE ? <OfficeRoot/> : <InvestRootLayout/>` (office build: no SQLite/seed/reminders; index.ts loads the
  reminder task only for InvestSuite, entry via require so it runs after it); `src/app/index.tsx` redirects to /office or /home.
- Office code: `src/office/` (officeCore.ts pure + `scripts/test_office_core.ts`, officeApi.ts supabase-js client with anonymous sign-in, session in
  expo-sqlite localStorage key investsuite-karyalay-auth; useMe.ts; ui.tsx navy kit; OfficeRoot.tsx), screens `src/app/office/` (index gate → welcome /
  (tabs)/dashboard; new-thana, join; tabs dashboard · कागज़ (placeholder) · सदस्य (list सभी/अधिकारी/कार्यालय, add sheet → 6-digit code + WhatsApp
  wa.me invite, tap → resend / new code / remove) · सेटिंग). चरण 1 done = these screens (owner-approved sample).
- चरण 2 क done (owner sample): InvestSuite सेटिंग top card `KaryalayCard` (settings/index.tsx; navy border, green when joined) →
  `(app)/settings/karyalay.tsx`: 6-digit code → `claimCode(code, 'officer')` (wrong / other_app messages), joined view थाना / जनपद / आप / कार्यालय
  (`officeNames`), "इस फ़ोन को कार्यालय से अलग करें" (confirm) → `leaveThana` = SQL `004_leave.sql` (officer/constable only; office then sees "कोड नहीं").
  Link cached on the phone `src/office/officerLink.ts` (localStorage `investsuite:karyalay_link`), refreshed from the server on focus (removed → cleared).
- चरण 2 ख done (owner sample; one कागज़ = one अधिकारी, office can edit + cancel): rules `src/office/taskCore.ts` (pure; tests
  `scripts/test_office_tasks.ts`: PETITION_SUBTYPES = InvestSuite PetitionType values, COURT_SUBTYPES = DocType values + Hindi labels, form ↔ tasks row
  (fields: matter, note, applicants / opponents / accused [{name, relation, father, address, mobile}], court_name, vad_sankhya, apradh_sankhya,
  applicable_sections, document_title — named like InvestSuite columns for step ग), titles, states sent/received/seen/done/removed + cancelled (= tasks.closed),
  filters, dashboard (इस हफ़्ते = created Mon–today), storagePath `<thana>/<task>/<time>_<name>`, b64ToBytes). Data `src/office/taskApi.ts` (list with
  embedded task_assignees + task_files ids, send / update (officer change = new assignee row) / cancel / resend / files via Storage "task-files" as
  ArrayBuffer + signed URLs), `useOfficeData` (tasks + members cache). UI kit 2 `src/office/ui2.tsx` (Section, Segmented, StatusPill, DateField = InvestSuite
  DatePickerModal — OfficeRoot imports '@/lib/i18n' for it, PersonCards with सम्बन्ध chips + small labels once filled, BottomSheet, NoteField). Screens:
  (tabs)/kagaz (segment सभी/न्यायालय/प्रार्थना पत्र, state chips लंबित/समय निकला/निस्तारित/रद्द, ⚙︎ sheet प्रकार/अधिकारी/तारीख, overdue red border, FAB; params
  ?member= / ?state= from the dashboard), `office/send.tsx` (2 steps + step bar + sticky actions; `?id=` edit; officer radio list with लंबित count and
  "not joined" warning; success screen), `office/task/[id].tsx` (status track भेजा→मिला→देखा→निस्तारित, details, files open / hold to delete, रद्द /
  फिर से चालू, दोबारा भेजें when removed), (tabs)/dashboard (4 tiles → filtered list, प्रकार chips, अधिकारी-वार table → that officer's list, overdue list).
  App icon (owner chose B of 3 flat samples): badge + थाना भवन + कागज़ ✓ — assets/office/icon.png (1024), adaptive-icon.png (content in the 66%
  safe zone, bg #1E3A5F), source icon.svg; set only for APP_VARIANT=office in app.config.ts; also the welcome screen logo.
  Sheets above the keyboard (owner: सदस्य जोड़ें hid behind it): ui2 `BottomSheet` = Modal statusBarTranslucent + `useSheetKeyboard` (grow-only kb height,
  like SentenceFieldInput) as paddingBottom, maxHeight = window − kb − top inset, focused box scrolled into view (TextInput.State.currentlyFocusedInput +
  measureLayout), main button in `footer` (stays above the keyboard). All office sheets use it (members add / actions, कागज़ filter, file pick, confirms).
  Tab labels = own `TabLabel` Text (default label cut Devanagari matras); Tabs `safeAreaInsets={{ bottom: 0 }}` (root KeyboardInsetView pads).
- चरण ग done (owner sample, option क = app open / foreground + background every ~15–30 min; no push server): rules
  `src/office/officerSyncCore.ts` (pure; tests `scripts/test_officer_sync.ts`: taskToPetition / taskToCourt, OfficeMeta, planTask create / restore /
  skip / keep, desiredStatus received / seen / done / removed, notices), engine `src/office/officerSync.ts` (`runOfficerSync` one run at a time: officer's
  tasks via `task_assignees!inner` → create PP / court rows with office_task_id + office_new = 1, files → documentDirectory/attachments + module_attachments
  source 'office', local notification kind 'office' with data.route (root _layout routes it), office edits → header fields only (people stay), cancelled →
  meta.cancelled, "दोबारा भेजें" after removal → row restored; status back by updating task_assignees.status), `markOfficeSeen` (detail screens),
  `queueOfficeSync` (repos: resyncDeadlineAlerts + delete). Columns prarthna_patra / nyayalay_documents office_task_id, office_json, office_new
  (_ensureColumn). Background: dep `expo-background-task` ~55.0.22, `src/office/officeBackgroundTask.ts` (task INVESTSUITE_OFFICE_SYNC, minimumInterval 15,
  defined from index.ts for InvestSuite only; registered at app start while joined / after joining, unregistered on अलग करें). Root _layout runs the sync
  after dbReady and on every return to the foreground. UI `src/office/OfficeOrigin.tsx`: list cards blue border + "📥 कार्यालय से" + नया / रद्द (कार्यालय),
  detail banner (time, from, टिप्पणी, रद्द), delete dialogs add OFFICE_DELETE_WARNING. सूचनाएँ: kind 'office' card (noticeCards `officeNew`, noticeRepo
  `getOfficeNewRows`, NoticeItem Landmark tile, filter chip).

- AI से चालानी (owner, step 1 = server side; app screen "⚡ झटपट चालानी" + "✨ AI से अलग करें" next, after the owner's sample choices):
  the Claude key is NEVER in the app — Supabase Edge Function `docs/office-app/functions/ai-chalani-extract/index.ts` (owner deploys it from the
  dashboard, secret ANTHROPIC_API_KEY; steps `docs/office-app/SETUP-ai-chalani.md`): POST {text} with the phone's Supabase session (anonymous sign-in,
  officeApi.ts) → admin.auth.getUser → `ai_take_quota` (SQL `sql/005_ai_usage.sql`: per phone AI_USER_DAILY_CAP 30, whole app AI_DAY_CAP 300 per India
  day; table ai_usage RLS on, only service_role) → @anthropic-ai/sdk 1.14.0 `messages.parse` + jsonSchemaOutputFormat (model AI_MODEL, default
  claude-haiku-5-5, effort low) → {ok, data: {source beat|yaksh|thanabhraman|mukadma|ncr|prarthna|unknown, refNo, refDate, sections, applicant,
  firstParty[], secondParty[] {name, relation पुत्र|पुत्री|पत्नी|'', father, age, village, address}, village, dispute}} or {ok:false, error code}
  (refused / limit / key / api / network → the app falls back to its own no-AI splitter). AI only splits fields; the चालानी text is always the app's
  own 126/135 format. Checked: `npx deno@2.9.9 check` + `bash scripts/office/test_sql.sh` (scripts/office/test_ai_quota.sql).
- ✨ स्मार्ट चालानी (owner's flow: button → one rough text box → "⚡ चालानी बनाएँ" → चालानी in the editor below → "✓ सहेजें" → card in the
  निरोधात्मक list): green "स्मार्ट चालानी" button under the NK search box → `(app)/nirodhatmak/smart-chalani.tsx`. Split = `aiSplitChalani`
  (`src/lib/smartChalaniAi.ts`: officeClient().functions.invoke('ai-chalani-extract') after ensureSession, 30 s timeout; answer re-checked by
  `cleanAiExtract`) merged over the app's own `ruleExtract` (always runs; पुत्र / पुत्री / पत्नी / उम्र / ग्राम / प्रथम-द्वितीय पक्ष / बनाम / GD / NCR / मु0अ0सं0 /
  धारा / dd.mm.yyyy) — no internet / AI → rule split alone, note "बिना AI के अलग किया — <reason>". Rules pure `src/lib/smartChalani.ts` (tests
  scripts/test_smart_chalani.ts build all 6 sys-fmt-bnss126-* formats with the real engine): source → format (unknown = बीट सूचना; 6 chips under
  "बनी हुई चालानी" switch the format on the same split), `chalaniValues` (person cards in parts, Tehsil, village, DateOfAction = today, Matter =
  `matterFromDispute` "… को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है", GD / DateOfBeet, NCR / DateOfNCR, FIRNO / SECTION, Applicant / Avedak /
  PPDate) over the format's static defaults + workspace keys; anything missing = "………" (editor blankFill strip) + `chalaniProblems` warning box.
  तहसील = हल्का (`tehsilOfVillage`: ग्राम पंचायत or its मजरा) else the last one used (`src/lib/db/smartChalaniRepo.ts`, localStorage). Letters =
  generateReport keepMarkers → markedToEditorHtml (same layout as formats/fill). Save = createNirodhatmakKaryvahi (today, village_name, format title
  without धारा, editor HTML, values_json) + saveReportRecord (module NK). Back with text / a चालानी → appAlert "चालानी सहेजी नहीं गई".
  NOW "AI चालानी सहायक" (owner, sample 1A 2A 3B 4A): ① type FIRST = 6 tiles (no chips under the चालानी any more) + only that type's boxes
  `TYPE_FIELDS` (बीट GD नं0 + तारीख, मुकदमा मु0अ0सं0 + धारा, NCR नं0 + तारीख, क्षेत्र भ्रमण हमराह, प्रार्थना पत्र तारीख; typed wins —
  `applyTyped`, empty box gets what the split found — `foundForBoxes`, red "ऊपर भरें" — `missingTypeFields`; another tile resets the boxes);
  ② green strip "✓ अपने-आप भरा" pills (पद, नाम, थाना, जनपद, तहसील, मजिस्ट्रेट, आज) → "बदलें" opens boxes for THIS चालानी only (settings
  untouched); ③ rough text → "AI से समझें" → card "AI ने समझा — जाँच लें" (persons, गाँव · विवाद; AI spelling fixes yellow via
  `markCorrected`) → "ठीक है, चालानी बनाएँ"; ④ editor + "🔄 क्या ठीक करना है?" → `aiSplitChalani(text, {source, fix, previous})` = the
  fixed answer REPLACES the split (boxes follow it) → built again. Function v2 (owner must re-deploy index.ts): body {text, source?, fix?,
  previous?}, answer `corrections` [{from,to}] + `v: 2`; a fix against the old function → reason old_function. Tests in test_smart_chalani.ts.
  AI विवरण (owner, sample 1A 2A 3A; function v3 — owner re-deploys): the AI also writes `vivran` = the विवाद का विवरण that fits "… के मध्य
  {{Matter}} ।" (SYSTEM VIVRAN_RULES: only facts from the text, 1–3 sentences, no names / dates / धारा of its own) in the style of `samples` =
  `pickVivranSamples` (pure smartChalani.ts: closest 4 by type + word overlap, ≤ 1500 letters) over `getVivranSamples` (smartChalaniRepo: Matter of the
  last 30 saved sys-fmt-bnss126-* चालानियाँ, that चालानी's names / fathers / गाँव + mobiles masked by `maskVivran`) + BUILTIN_VIVRAN; Matter =
  `matterOf(ex)` (vivran, else matterFromDispute). 1A: DocumentEditor prop `aiMark` = that text light blue — compact preview shows a window around it
  (`markParts`, infoCopy.ts), full-screen editor paints it via `markTextScript` (CSS Highlight API 'isai', saved HTML unchanged) + legend "नीला = AI ने
  लिखा". 2A: box "✏️ विवरण में क्या बदलना है?" + VIVRAN_CHIPS (`addChip`) → `aiRewriteVivran` (body {mode:'vivran', text, source, vivran, fix, samples},
  answer {vivran, v: 3}; older function → old_function) → only Matter changes, built again. 3A: "🛡 जाँच · n में से m ठीक" card on top of the letters =
  `chalaniChecks` (live from the editor: each name as often as in the built letters, both पक्ष, chalaniProblems + "………" left, "126/135" kept, the AI
  विवरण holds no number / धारा / "X पुत्र" name the rough text lacks) — replaced the old "⚠ एक बार देख लें" box. The old fix box is now labelled
  "🔄 नाम / पक्ष / गाँव में कुछ ठीक करना है?" (same logic). Tests in test_smart_chalani.ts.

  "AI ने समझा" card editable (owner, sample approved — looks as before): the 3 boxes प्रथम पक्ष / द्वितीय पक्ष / गाँव · विवाद are TextInputs
  (`CardBox`, green border while typing) holding `peopleText` ("1. नाम पुत्र पिता, 32 वर्ष" one line per person) / `placeText` ("ग्राम X · विवरण");
  `applyCardEdits` (smartChalani.ts, pure; test in test_smart_chalani.ts) reads them back (`parsePersonLine`: number, पुत्र/पुत्री/पत्नी, ", n वर्ष" /
  "उम्र n"; a box left as shown changes nothing; persons of the old गाँव move to the edited one) → `cardEx` = what build / type switch / fix use; the
  card's corrected words now show as a line "🟨 AI ने वर्तनी सुधारी: a → b" (TextInput can't paint). A विवरण typed by the officer is not blue and not
  checked as "आपने नहीं बताया" (`ownVivranRef`). Edited गाँव → तहसील looked up again.
- AI 170 गिरफ्तारी चालानी (owner, sample 1A 2A 3A; same smart-chalani screen): top switch "126/135 चालानी | 170 गिरफ्तारी चालानी" (1A,
  `handleMode` resets the type); 170 = 4 tiles मुकदमा / PRV लायी / प्रार्थना पत्र / क्षेत्र भ्रमण + एकपक्षीय / उभयपक्षीय (2A; मुकदमा only एक) →
  `formatId170` = the 7 sys-fmt-bnss170-*; type boxes `FIELDS_170` (मुकदमा मु0अ0सं0 / धारा / वादी, all गिरफ्तारी का समय, क्षेत्र भ्रमण रपट नं0 + तारीख from
  getOpenRawangis + हमराह). Rough text = नाम, पिता, उम्र, पता, स्थान, समय, सूचना, विवाद (owner). 3A: the AI (function mode '170', v 4 — owner re-deploys
  ai-chalani-extract) gets the format's own GdStart / Kr1–Kr6 boxes (time put in by `prefillBox`) and fills ONLY their "………"; `acceptFilled` keeps an AI box
  only when every fixed word + «mark» is unchanged (else the format's box), its fills = blue (DocumentEditor `aiMark` now takes a list; infoCopy `markList`).
  Card adds "सूचना किसे दी" (PRV InformedTo / InformLine(2)); एक = one "गिरफ्तार व्यक्ति" box. `checks170` (names, both पक्ष, समय, ………, 170, new numbers / names in
  the fills). Fix box → AI again with the last answer. No AI → rule split + format boxes with ………. Rules pure `src/lib/smartChalani170.ts`, call
  `aiSplit170` (smartChalaniAi.ts, 60 s); tests in test_smart_chalani.ts build all 7 formats.
- ✨ AI GD लेखक (owner's gd-entry-writer skill, sample 1A 2A 3A 4A): GD list button "AI से GD लिखें" (MODULE_COLORS.gd.light) → `(app)/gd/ai-writer.tsx`:
  1 GD type first = 6 tiles रवानगी / वापसी / तस्करा / आमद मजरूब / FIR-NCR / अन्य (`GD_AI_KINDS` in pure `src/lib/gdAi.ts`; each names the parts of
  `assets/gd-ai/gd_guide.json` it sends — built from the owner's docs/gd-ai/entry-types.md by `python3 -I scripts/gd_ai/build_guide.py`, ≤ MAX_GUIDE 20000);
  green strip पद (उ0नि0) / नाम / थाना / जनपद from settings ("बदलें" = this GD only); open रवानगी box (4A वापसी repeats its work, 4B other type → AI
  writes its वापसी first = 2 GDs); 2 rough text → "GD लिखें" → Supabase function `docs/office-app/functions/ai-gd-writer/index.ts` (owner deploys,
  steps docs/office-app/SETUP-ai-gd.md; same ANTHROPIC_API_KEY + ai_take_quota as स्मार्ट चालानी; SYSTEM = the skill's rules with the officer from
  <officer>, guide cached) via `src/lib/gdAiClient.ts`; 3 each entry an editable box (first line = heading) + cards सुधरे शब्द / जोड़ी गयी बातें /
  पुष्टि नहीं हुई / सुधार संकेत, "❓ AI पूछ रहा है" when facts are missing (".........." in the text), "🔄 क्या ठीक करना है?" → दोबारा लिखवाएँ;
  FormSaveBar "✓ GD सहेजें" → createGdEntry in order (1.1 s apart: created_at is whole seconds and decides रवानगी → वापसी), `pairProblem` = the add
  screen's rule. No AI → error with the reason (no rule-based writer). Tests scripts/test_gd_ai.ts.
  Model NOW (owner, cost — Sonnet ~₹2–3 per GD was too dear): claude-haiku-5-5 again (env GD_AI_MODEL), guided by the app's own samples:
  assets/gd-ai/gd_samples.json (`python3 -I scripts/gd_ai/build_samples.py`: the 3 GD ⓘ notes' h2 samples, names around पुत्र/पत्नी + mobiles masked,
  + the owner's approved templates first, `approved`); `pickSamples(kind, text)` (gdAi.ts; tile's samples, word overlap, ≤ MAX_SAMPLES 5000, top 3)
  → body `samples` → <samples> + SYSTEM rule 10 (closest sample's structure; "(अधिकारी का मंज़ूर ढाँचा)" wins). max_tokens 16000, app timeout 90 s. अवकाश पर रवानगी = owner's own sample (rule 9 in SYSTEM + SKILL.md learned templates).
  v2 = rules OUTSIDE the app (owner: "app बस input / output", Sonnet again to measure the cost; Dec 22 Sonnet bill $0.10 = 70 % guide cache write):
  the phone sends only kind / text / officer / open रवानगी (gdAiClient no longer bundles gd_guide.json / gd_samples.json); the function picks
  the guide + samples itself from data INLINED at its end by `node scripts/gd_ai/build_function.mjs` (GENERATED markers; copies the import-free
  `src/lib/gdAiPick.ts` = KIND_GUIDE core / extra, guideFor, pickSamples, wordSkeleton; test_gd_ai checks the copy is current). `guideFor(kind,
  sections, text)`: core parts always + at most 2 extra parts sharing 2+ words with the text → guide ~half (रवानगी 8k → 4k letters). SYSTEM is the
  cached block now (same for every type → any next GD within 5 min reads it); default model claude-sonnet-5-5 (env GD_AI_MODEL), VERSION 2. Old apps
  still work (their guide / samples are ignored).
  Sonnet speed (owner: "sonnet model kaam nhi kr rha"): effort low, ONE try (maxRetries 0) of 80 s so it ends before the phone's 90 s; timeout → 'slow',
  model 404 / 400 → 'model' (app REASONS); every call logs ms / model / stop reason / tokens (no GD text) → Edge Functions Logs.
  Court bug (owner, APK 71: "न्यायलय कार्य सरकार हेतु रवानगी" → "रवानगी उ0नि0 क्षेत्र भ्रमण … विवरण कार्य सरकार इस प्रकार है कि …"): the typo found no
  court sample and the क्षेत्र भ्रमण templates won on their +2 bonus. `pickSamples` now compares `wordSkeleton` (matras / halant / bindu dropped), skips
  COMMON_WORDS (रवानगी, हेतु, कार्य, सरकार, बनाओ …), gives an approved template +2 and the "(अधिकारी का मंज़ूर ढाँचा)" label only when its TITLE matched a
  word, and returns '' when nothing matched. SYSTEM rules 11 (another work's template never; "विवरण कार्यसरकार इस प्रकार है" only in वापसी) + 12 (न्यायालय —
  now the app format's words, see the next note).
  Court work (owner, next bug: "न्यायलय 235/26 धारा 115(2) में बयान हेतु रवानगी" → invented "मय हमराह म0का0 .........." mid-line): SYSTEM rule 12 = the
  app's रवानगी format CWork lines word for word (heading "रवानगी उ0नि0 मा0 न्यायालय जनपद <जनपद>", गवाही / केस डायरी / तामील / पैरवी parts, "… को रवाना हुआ।");
  a bare "बयान" = the officer's own गवाही + one ask; हमराह only when told or a person goes along; the महिला check only for a woman / पीड़िता really taken.
  जाँच अधिकारी (owner: 183 बयान पर बिना महिला आरक्षी / माता-पिता के GD बना दी): SYSTEM check list per task (महिला / पीड़िता, महिला अभियुक्ता,
  गिरफ्तारी, रिमाण्ड, रवानगी, वापसी, FIR, मजरूब, लाश) → missing fact = ".........." + questions "1. … 2. …" in `ask`; a rule the officer says was
  not met → unverified "⚠ नियम: …". Server-only (no app change); SKILL.md copy has the same section.

- 🤖 AI सहायक = only Claude (owner: "केवल claude"): `AIProviderManager.execute` cloud branch → `askClaude` (`src/ai/copilotClaude.ts`, invoke
  'ai-copilot' after ensureSession, 50 s, Hindi REASONS) → Supabase function `docs/office-app/functions/ai-copilot/index.ts` (owner deploys, steps
  docs/office-app/SETUP-ai-copilot.md; same ANTHROPIC_API_KEY + ai_take_quota; messages.create, effort low, max_tokens 4000; history cleaned to
  alternating turns). Gemini key card in settings → `ClaudeInfoCard` (geminiDirect.ts left, unused); _layout provider "Claude (AI Copilot)", no endpoint.
  Case data sent (owner's rule) = `buildSafeCopilotContext` (`src/ai/copilotSafeContext.ts`, pure; tests scripts/test_copilot_safe_context.ts): धारा, crime
  type, कार्यवाही names + status (+ priority; numbers in names scrubbed), law search hits, फर्द KB — NEVER मु0अ0सं0, names, address, mobile, dates,
  कार्यवाही contents, केस डायरी, tool results. History sends user turns + only Claude's own answers (offline app answers can hold case data).
  aiRestrictCaseData on → no case part at all. Failure → offline answer + "⚠️ ऑनलाइन AI से जवाब नहीं मिला: <reason>".
  Copilot sheet keyboard (owner's screenshot: a blank band under the composer, "हमेशा खुली रहती है"): Android no longer uses KeyboardAvoidingView
  'height' — `useCopilotKeyboardPad` (AICopilotModal.tsx, like DocumentEditor: grow-only while open, 0 on hide, suspendKeyboardInset) pads the body by
  kb + NAV_BAR_INSET while the keyboard is up; composer bottom = NAV_BAR_INSET when closed. iOS keeps KAV 'padding'.

## SOP library
- Seeds in `assets/seed/`: `sop_index.json`, `sop_struct_1.json`, `sop_struct_2.json`,
  `sop_explain_1.json` (owner's files, byte-for-byte — except owner-asked fixes: sop-up-b2-01 शारीरिक क्षति "सामान्य कारण"
  = 16 separate points in sop_struct_1 + sop_seed_1 (seed_version 2); sys-sop-fsl-coc परिभाषा = owner's simple-words text
  (sop_struct_2 intro block t with \n + •, sop_seed_2 description, seed_version 2); its प्रमुख शब्द = owner's 5 IO-view terms with the lead line in the terms block's optional `t` (TermsBlock shows it; seed_version 3); बुनियादी आधार + साक्ष्य का प्रलेखन = owner's numbered text as terms blocks (label + explanation; the 5 प्रलेखन points the owner's text didn't cover kept as label-only rows; seed_version 4; सूची-निर्माण, सुरक्षा एवं साक्ष्य प्रतिधारण = owner's text, 'two' block + lead line in optional `t` (TwoBlock shows it; seed_version 5); चेकलिस्ट: the 4 बुनियादी आधार steps replaced by the owner's IO checklist (19 steps `sop-fsl-coc.io1..19` in 6 groups, sop_index.json; entry `ci` = intro above the checklist, step `gi` = line under its group heading — SopChecklistTab)); files stay compact one-line JSON). Add future
  `sop_explain_<n>.json` files to the list in `src/ai/sopExplain.ts`.
- Tasks done: L29, L30A (structured viewer), L30B (checklist), L32 (समझें tab).
  Photos (`sop_images` table, "part 3") not supplied yet — the फोटो tab stays hidden.

## UP Police Regulations (L35)
- Sidecar `assets/reg/reg_index.json` (509 paras, 87 done after L38) and seeds
  `assets/seed/reg_seed_<n>.json` (owner's files, byte-for-byte; 1–3 = 109+47+109 rows). New seed files are
  picked up automatically (`require.context` in `src/lib/regulations/regSeedFiles.ts`).
- Pure helpers + tests: `src/lib/regulations/regCore.ts`,
  `node --experimental-strip-types --test scripts/test_regulations.ts`.
- Hub `knowledge/regulations.tsx?act=uppr|pocso` (one screen per Act, opened from its own card in the Law library like BNS/BNSS/BSA); reader `components/knowledge/RegulationViewer.tsx`
  (content_type 'regulation', own error boundary → LawDetail fallback);
  Copilot `src/ai/regLookup.ts` (REG_LOOKUP).
- L36 POCSO Act 2012: `assets/seed/pocso_seed.json` + `assets/reg/pocso_index.json` (byte-for-byte),
  same viewer/hub/REG_LOOKUP. Act from id prefix (`sys-reg-pocso-` → 'धारा', `actOfId` in regCore);
  POCSO order by `compareSectionNo` (42 < 42A < 43). Sensitive: list/search show title only, share
  adds 'गोपनीय' prefix, never log description text.
- L37A महिला संरक्षण कानून: `assets/reg/women_index.json` (124 rows, 5 Acts) + seeds
  `assets/seed/women_seed_<act>.json` (pwdva 38, posh 31, itpa 30, dowry 14, irwa 11 — L37B done;
  new files are picked up by the glob). Ids `sys-reg-<act>-<no>`, '0' = 'अधिनियम एक नज़र में'.
  Act metadata in `ACT_META`/`WOMEN_ACTS` (regCore). Law library has one "महिला कानून" card →
  `regulations?act=women` (5 Act cards) → `?act=pwdva` etc. Examples tab: numbered cards,
  'वास्तविक निर्णय' / 'काल्पनिक उदाहरण' badges + filter. Sensitive like POCSO (`isSensitiveId`).

## BNS संदर्भ (Delhi Police BNS Handbook)
- `assets/ref/bns_compare.json` (595 rows, 144 BNS text keys; in memory via `src/lib/bnsRef/bnsCompare.ts`,
  not SQLite), `assets/seed/bns_ref_seed.json` (10 rows, content_type 'bns_ref', seeded via
  `bnsRefSeed.ts` in the same pipeline; opened in RegulationViewer), `assets/law/law_map.json` = v2
  (adds IPC 309 → BNS 226). Pure finder + tests: `bnsCore.ts`, `scripts/test_bns_ref.ts`.
- Screen `knowledge/bns-ref.tsx` (card in Law library); Law list chip "BNS संदर्भ";
  Copilot appends handbook rows for "IPC n"/"BNS n" (not for REG_LOOKUP) and sends them as context.
- Handbook cog/bail flags are unverified vs the BNSS First Schedule (see owner's discrepancy report).

## न्यायिक निर्णय (पुलिस) — case notes (L39)
- Seeds `assets/seed/cases_seed_<n>.json` (glob in `regSeedFiles.ts`; 1–3 = 21+20+20 = 61 rows) + sidecar `assets/reg/cases_index.json` (61 paras, 18 chapters, part 'CASE', merged in
  `regIndex.ts`). Rows `sys-case-<slug>`, content_type 'case_note', act 'case' in regCore.
- Hub `knowledge/cases.tsx` (card on top of the Court Judgment category list; moved out of the Law library), pure helpers + tests `src/lib/cases/caseCore.ts`,
  `scripts/test_cases.ts`. Viewer: tab 2 parses ✔ / ✘ / sub-headings (`parseSimpleItems`), sticky
  header shows "# headline" + "(Case — citation)"; related cases chip heading "बाद के निर्णय".
- Copilot CASE_LOOKUP `src/ai/caseLookup.ts` (full party name, alias list, or a name word next to a
  "ruling" cue; "कौन सा फ़ैसला …"). Law list chip "न्यायिक निर्णय" (TYPE_CHIPS in list.tsx).
