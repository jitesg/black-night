# InvestSuite — DESIGN.md

How the app should look and feel. Read this before building or changing any screen (people and AI agents alike).
Based on **Material Design 3 (M3)** — Android's own design system — with the app's own colours, and on the owner's decisions
(CLAUDE.md is the detailed log). Code tokens: `src/lib/theme.ts` (base colours) + `src/lib/designTokens.ts` (M3 roles, module
colours, text roles, touch size; tested in `scripts/test_design_tokens.ts`).

> Status: चरण 0 (this file + tokens) and चरण 1 (home screen v3) are done; चरण 2 done for sheets (AppSheet), dialogs (appAlert),
> formats/fill, the header (64 dp, title 20) and the मुकदमा / न्यायालय / प्रार्थना पत्र list cards; चरण 3 done for the GD, निरोधात्मक, हल्का
> and ज्ञानकोष lists (no module tiles on list cards — owner); चरण 4 क done for the 4 detail screens (components/common/DetailParts.tsx). चरण 4 ख done for the 5 add forms (components/common/FormParts.tsx: numbered FormSection cards, 13 / 600 labels, bottom FormSaveBar). चरण 5 क done for the केस डायरी tab cards (left fir edge, tags, ⋮ menu, ▼ gaps) and the नई केस डायरी form (2 cards + quick place chips). चरण 5 ख: डायरी देखें = पर्चा paper card + 48 dp bottom bar. प्रविष्टि जोड़ें = cards with a fir / green left edge, segment bar, bottom save bar. कार्यवाही tab = flat cards with a priority edge, tonal status chips, 40 dp action row, M3 filter chips. कार्यवाही विवरण = hero + photo grid + one card per knowledge section. Other screens move to it step by step (owner's plan: लंबित कार्यवाही = design B (count boxes + समय निकला / आने वाले / बिना तारीख groups). कार्यवाही जोड़ें = design B (one card + info line + FormSaveBar). सामान्य विवेचना चेकलिस्ट = design A (one list, fir ticks, "✓ जुड़ी" chip, FormSaveBar "✓ n कार्यवाही जोड़ें"). रिमाइंडर सूची = design C (M3 tabs, ring summary, one surface per group, rows with type icon + one chip line + ⋮). रिमाइंडर जोड़ें / बदलें (design B): cards क्या + कब, then "और विकल्प" = one list surface of 60 dp rows (icon tile · label · value in successText · ›), each opening an AppSheet; FormSaveBar. Batch 1: रिमाइंडर जाँच = status box + one settings list; सूचनाएँ = flat cards with a 4 dp urgency edge (no shadow) + M3 filter chips; मेरी रिपोर्टें (was हाल के कार्य) = M3 tabs with counts + one list surface per day, actions in ⋮. बैच 2: सेटिंग्स मुख्य / सूचनाएँ / दिखावट / भाषा = same list-surface rows (60 dp, 40 dp round icon), group heads 14 / 600 primary, switches + radios in THEME primary. बैच 3: सुरक्षा / बैकअप / खोज / रिमाइंडर सेटिंग use components/settings/SettingParts.tsx (one place for these rows).
> चरण 2 shared pieces — header, sheets, dialogs, format boxes, list rows; चरण 3 each module's list screen; चरण 4 detail / add screens).
> Until a screen is moved, do not "half-move" it — change it only when that step is done, with a sample first.

## 1. Principles

1. **Task first.** The officer opens the app to start or finish work. The most frequent actions and anything overdue sit at the top.
2. **Readable in sunlight.** Every text ≥ 4.5:1 against its background (big / bold text and icons ≥ 3:1). No grey-on-grey.
3. **Easy to hit.** Every touchable ≥ 48 × 48 dp (visible part may be smaller — add `hitSlop` via `touchSlop()`), ≥ 8 dp apart.
4. **Calm surfaces.** Group with spacing, dividers and surface tones — not a card and a shadow around everything.
5. **Colour has a meaning.** Red = something is late / wrong. Amber = due today / pending. Green = done / primary action.
   Each module has ONE colour everywhere. Never use colour as the only signal (add a word, a ✓ or an icon).
6. **Hindi first.** Devanagari needs height: never clip text with fixed heights; one-line labels only where short and safe.
7. **Light and dark both.** Use tokens, never hard-coded `#111827` text on a card (CLAUDE.md "Dark mode").

## 2. Colour

### Base (theme.ts — unchanged)
| Token | Light | Dark | Use |
|---|---|---|---|
| background | #F7FAF5 | #14201A | screen |
| card | #FFFFFF | #1C2B22 | surfaces (lists, panels) |
| foreground | #111827 | #F1F5F9 | main text |
| mutedForeground | #5D6B5D | #9CAFA3 | secondary text (5.6:1 / 6.4:1) |
| primary | #16A34A | #4ADE80 | primary buttons, focus, icons — **not small text on white** (3.3:1) |
| border | #E3E9E2 | #324539 | outlines |
| destructive | #DC2626 | #F87171 | delete / error actions |

### M3 roles (designTokens.ts `ROLES`)
| Role | Light | Dark | Use |
|---|---|---|---|
| primaryContainer / on… | #DCFCE7 / #14532D | #163322 / #BBF7D0 | hero card, chosen segment, summary strip |
| surfaceContainer | #F1F5F1 | #18261E | a region that groups controls (home quick-action grid) |
| outlineVariant | #E3E9E2 | #324539 | dividers inside a surface |
| errorContainer / on… | #FEE2E2 / #991B1B | #3A1F22 / #FECACA | **only** for overdue / failed things |
| warningContainer / on… | #FEF3C7 / #92400E | #3B2F12 / #FDE68A | "आज", pending |
| successText | #15803D | #4ADE80 | small green text / numbers |
| warningText | #B45309 | #FBBF24 | small amber text |

### Module colours (designTokens.ts `MODULE_COLORS`, tile = colour at 8 % via `moduleTint`)
| Module | Light | Dark |
|---|---|---|
| मुकदमा (fir) | #7C3AED | #B9A3FB |
| न्यायालय (court) | #1D4ED8 | #60A5FA |
| प्रार्थना पत्र (pp) | #2D52B8 | #93A8F4 |
| GD (gd) | #A14A07 | #FBBF24 |
| निरोधात्मक (nk) | #C81E1E | #FCA5A5 |
| हल्का / बीट बुक (halka) | #0F766E | #5EEAD4 |
| रिपोर्ट (report) | #15803D | #4ADE80 |

Older screens still use their own module shades (e.g. PP blue #2D52B8 buttons, NK red #DC2626 rings) — they move to these in चरण 3.
No gradients as decoration (they were the home "और काम" tiles: white text at 3.2:1).

## 3. Text (designTokens.ts `TYPE`)
| Role | Size / weight | Use |
|---|---|---|
| headline | 22 / 600 | the one big line of a screen (home greeting) |
| title | 16 / 600 | section titles ("मेरा काम", "कार्य जारी रखें") |
| itemTitle | 14 / 600 | a row's / card's name |
| body | 14 / 400 | reading text |
| bodySmall | 13 / 400 | the line under a name (meta) |
| label | 12 / 600 | chips, badges, tile captions, buttons in tight spots |
| stat | 22 / 600 | a big count |

Nothing under 12. No UPPERCASE / letter-spaced Hindi headings. No emoji as icons in UI text (TalkBack reads "calendar emoji") — use
lucide icons; a greeting's 👋 is fine. Section titles are `accessibilityRole="header"`.

## 4. Space, shape, elevation
- 4 dp rhythm: 4 / 8 / 12 / 16 / 20 / 24. Screen side padding 16 (20 on format pick lists). Gap between home sections 20–24.
- Radius (`SHAPE`): small 8 (chips, badges), medium 12 (icon tiles, boxes, buttons), large 16 (surfaces, sheets' cards).
- **No decorative shadows.** A surface is told apart by its tone (card on background, surfaceContainer). Shadow only for things that
  float (sheets, menus, a raised chosen segment).
- One surface per group, rows split by `outlineVariant` dividers — not one card per row.

## 5. Components
| Need | Use |
|---|---|
| Section title + "सब देखें" | Title text + text button (`touchSlop`), not "›" glyphs alone |
| One of 2–3 choices (हफ़्ता / महीना) | M3 segmented button: outlined pill, chosen part = primaryContainer + "✓ " |
| Format choice field | `FormatKeyDropdownInput` — one segment bar, ▾ menu when it doesn't fit (owner design B) |
| List of items | one surface, rows ≥ 48 dp (usually 56–60), 40 dp module tile, name (itemTitle) + meta (bodySmall), chevron |
| Counts | one surface split in parts (home "और काम"), count in module colour (stat), caption (label, muted) |
| Overdue / warning block | errorContainer card (only late things) / warningContainer chip |
| Quick actions | grid in a surfaceContainer region, 48 dp tinted icon tiles, label under — all visible (no sideways scroll) |
| Sheet from the bottom | `AppSheet` (CLAUDE.md step 7) |
| Confirm / message | `appAlert` (never `Alert.alert`) |
| Person details | `PersonGroupInput` card |
| Date / time | `DateField` / format time box (24 h) |
| Tick in a format | `FormatKeyCheckboxInput`; several related ticks → `tiles` option (one row) |
| Tablet lying down (≥ 840 dp) | list-detail: left pane 30 % (module list, else the app menu) + screens on the right — `splitView`, `src/lib/splitPane.ts`, `components/split/*` |

Every touchable: `accessibilityRole` + `accessibilityLabel` (icon-only buttons always).

## 6. Do / Don't
**Do**
- Put the most-used actions and late items first; keep the first screen useful without scrolling.
- Check contrast for every new colour pair (add it to `scripts/test_design_tokens.ts`).
- Use `isoToDmy` etc. for dates (dd/mm/yyyy), `appAlert`, `AppSheet`, tokens — CLAUDE.md lists the shared pieces.
- Show a sample (HTML at phone width, light + dark) and get the owner's "लगा दो" before changing a screen.

**Don't**
- Card + shadow around every section; gradients as decoration; every element equally colourful.
- Red for "look here" when nothing is late; colour alone to show a state.
- Text under 12, controls under 48 dp touch area, hidden content in sideways scrolls (except real carousels).
- Hard-coded colours in screens (use THEME / designTokens); `Alert.alert`; raw `*_date` values in Text.
