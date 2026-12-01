/**
 * Template Validation Service — SSOT
 *
 * Single reusable validation engine for all fill-format screens.
 * Builds a per-field error map so each field can show its own inline error.
 */
import type { FormatKey } from '@/lib/db/predefinedFormatRepo';
import { isKeyVisible } from '@/lib/formatShowIf';
import { findCard, parseSentenceConfig, parseSentenceValue, pendingSlots } from '@/lib/sentenceField';
import { isEvenCount } from '@/lib/nkGdFetch';

export interface ValidationResult {
  /** keyed by key_name → error message; empty if field is valid */
  fieldErrors: Record<string, string>;
  /** key_name of the first invalid required field, or null if all valid */
  firstErrorKey: string | null;
  /** true when at least one required field is empty */
  hasErrors: boolean;
}

/**
 * Validate all required keys in a dynamic-key list against current values.
 * Returns a per-field error map, the first invalid key (for scroll-to), and
 * a boolean hasErrors flag — all derived from a single pass.
 */
export function validateRequiredFields(
  keys: FormatKey[],
  values: Record<string, string>
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  let firstErrorKey: string | null = null;

  for (const key of keys) {
    // "कितनी किता चालानी" (owner): {"even": true} → only 2, 4, 6 … (both parties' चालानी)
    if (/"even"\s*:\s*true/.test(key.dropdown_options ?? '') && values[key.key_name]?.trim() && isKeyVisible(key, values) && !isEvenCount(values[key.key_name])) {
      fieldErrors[key.key_name] = 'चालानी दोनों पक्षों की होती है — संख्या सम (2, 4, 6 …) होनी चाहिए';
      if (!firstErrorKey) firstErrorKey = key.key_name;
      continue;
    }
    // {"min": 1} (owner, "कितने अदद वाहन" number box): a typed count must be at least that much (0 is not a count)
    const minN = /"min"\s*:\s*(\d+)/.exec(key.dropdown_options ?? '')?.[1];
    if (minN && values[key.key_name]?.trim() && isKeyVisible(key, values) && !(Number(values[key.key_name].trim()) >= Number(minN))) {
      fieldErrors[key.key_name] = `संख्या ${minN} या उससे ज़्यादा लिखें`;
      if (!firstErrorKey) firstErrorKey = key.key_name;
      continue;
    }
    // {"needOne": "<OtherKey>"} (owner, धारा घटोत्तरी / बढ़ोत्तरी): this box or the other one must be filled
    const needOne = /"needOne"\s*:\s*"([A-Za-z0-9_]+)"/.exec(key.dropdown_options ?? '')?.[1];
    if (needOne && isKeyVisible(key, values) && !values[key.key_name]?.trim() && !values[needOne]?.trim()) {
      fieldErrors[key.key_name] = 'घटाई या बढ़ाई गई धारा में से कम से कम एक भरें';
      if (!firstErrorKey) firstErrorKey = key.key_name;
      continue;
    }
    if (key.is_required !== 1) continue;
    if (!isKeyVisible(key, values)) continue; // hidden by its showIf

    // accused_group / person_group: valid when the JSON array has at least one entry with a name filled
    if (key.field_type === 'accused_group' || key.field_type === 'person_group') {
      const emptyMsg = key.field_type === 'accused_group'
        ? `${key.label || key.key_name}: कम से कम एक अभियुक्त का नाम भरें`
        : `${key.label || key.key_name}: कम से कम एक व्यक्ति का नाम भरें`;
      let hasNamed = false;
      try {
        const arr = JSON.parse(values[key.key_name] ?? '[]');
        hasNamed = Array.isArray(arr) && arr.some((e: { name?: string }) => e.name?.trim());
      } catch { /* treat as invalid */ }
      if (!hasNamed) {
        fieldErrors[key.key_name] = emptyMsg;
        if (!firstErrorKey) firstErrorKey = key.key_name;
      }
      continue;
    }

    // sentence (card + blanks): a card chosen and every required blank filled
    if (key.field_type === 'sentence') {
      const cfg = parseSentenceConfig(key.dropdown_options);
      const v = parseSentenceValue(values[key.key_name]);
      const name = key.label || key.key_name;
      let msg = '';
      if (!v.legacy) {
        if (!findCard(cfg, v.card)) msg = `${name}: एक कार्ड चुनें`;
        else {
          const n = pendingSlots(cfg, v, values).length;
          if (n) msg = `${name}: ${n} जगह भरना बाकी`;
        }
      }
      if (msg) {
        fieldErrors[key.key_name] = msg;
        if (!firstErrorKey) firstErrorKey = key.key_name;
      }
      continue;
    }

    // item_group: at least one row with something typed (tick columns don't count)
    if (key.field_type === 'item_group') {
      let filled = false;
      try {
        const arr = JSON.parse(values[key.key_name] ?? '[]');
        filled = Array.isArray(arr) && arr.some((r: Record<string, unknown>) =>
          Object.entries(r ?? {}).some(([k, v]) => !/^(need|is)/.test(k) && typeof v === 'string' && v.trim() && k !== 'role'));
      } catch { /* invalid */ }
      if (!filled) {
        fieldErrors[key.key_name] = `${key.label || key.key_name}: कम से कम एक भरें`;
        if (!firstErrorKey) firstErrorKey = key.key_name;
      }
      continue;
    }

    if (!values[key.key_name]?.trim()) {
      fieldErrors[key.key_name] = `${key.label || key.key_name} is required`;
      if (!firstErrorKey) firstErrorKey = key.key_name;
    }
  }

  return {
    fieldErrors,
    firstErrorKey,
    hasErrors: firstErrorKey !== null,
  };
}

/**
 * Clear a single field's error from an existing error map.
 * Returns a new map (immutable update) — safe to call in onChange handlers.
 */
export function clearFieldError(
  fieldErrors: Record<string, string>,
  keyName: string
): Record<string, string> {
  if (!fieldErrors[keyName]) return fieldErrors;
  const next = { ...fieldErrors };
  delete next[keyName];
  return next;
}
