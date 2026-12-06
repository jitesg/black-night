/**
 * The app's own font (owner, after the tablet test: Samsung's font setting — even "Default" = SamsungOne — draws English letters /
 * numbers / a chosen handwriting font WIDER than Android measured them, so short labels ended in "…": "5 दिन ऊ…", menu counts "..").
 * "AppSans" = Noto Sans Devanagari (Hindi + English + numbers) as 4 static weights 400 / 500 / 600 / 700, made from the bundled
 * variable font (assets/fonts/AppSans-*.ttf, SIL Open Font License) and registered as ONE Android font family by the expo-font
 * plugin (app.json → res/font + ReactFontManager.addCustomFont), so fontWeight picks the right file. Measuring and drawing then use
 * the same font on every phone, whatever its font setting. Android only — selectableText.tsx puts it under every Text / TextInput
 * that has no fontFamily of its own (an own fontFamily such as 'serif' / 'monospace' still wins). An APK without the font
 * resources just falls back to the system font.
 */
export const APP_FONT = 'AppSans';
