/**
 * चेकलिस्ट "अपराध प्रकार" grid (owner, ज्ञानकोष new layout part 7): which crime types the checklist items cover, with counts and an
 * emoji per type (crime_taxonomy_seed ids). Pure — tests scripts/test_knowledge_visits.ts.
 */
export const CRIME_EMOJI: Record<string, string> = {
  murder: '🔪', attempt_to_murder: '🗡️', culpable_homicide: '⚰️', death_by_negligence: '⚠️', hurt_grievous_hurt: '🩸',
  assault_criminal_force: '💔', rape: '🚺', sexual_harassment: '👩', kidnapping_abduction: '🚐', human_trafficking_unlawful_compulsory_labour: '⛓️',
  rape_gang_rape: '🚺', pocso_sexual_assault: '🧒', dowry_death: '💍', cruelty_husband_relatives: '🏠', domestic_violence: '🏠',
  theft: '💰', robbery: '🏃', dacoity: '🔫', snatching: '👜', criminal_breach_of_trust: '🤝', cheating_fraud: '🎭',
  forgery_fake_documents: '📄', criminal_trespass_housebreaking: '🚪', cyber_crime: '💻', ndps: '💊', arms_act: '🔫',
  sc_st_act: '⚖️', road_accident: '🚗', rioting_unlawful_assembly: '👥', criminal_intimidation_extortion: '😠',
};

export function crimeEmoji(id: string): string {
  return CRIME_EMOJI[String(id ?? '').toLowerCase()] ?? '📋';
}

/**
 * Short names for the चेकलिस्ट item card pills (owner, design B — 2 columns): the full taxonomy names are too long for a pill
 * ("साइबर अपराध / ऑनलाइन धोखाधड़ी"). Unknown id → '' (the card then uses the full name). Full names stay in the "अपराध प्रकार चुनें" grid.
 */
export const CRIME_SHORT: Record<string, string> = {
  murder: 'हत्या',
  attempt_to_murder: 'हत्या का प्रयास',
  culpable_homicide: 'सदोष मानव वध',
  death_by_negligence: 'लापरवाही से मृत्यु',
  hurt_grievous_hurt: 'चोट / गंभीर चोट',
  assault_criminal_force: 'आत्महत्या दुष्प्रेरण',
  rape: 'बलात्कार',
  sexual_harassment: 'यौन उत्पीड़न',
  kidnapping_abduction: 'अपहरण',
  human_trafficking_unlawful_compulsory_labour: 'मानव तस्करी',
  rape_gang_rape: 'सामूहिक बलात्कार',
  pocso_sexual_assault: 'पॉक्सो',
  dowry_death: 'दहेज हत्या',
  cruelty_husband_relatives: 'पति/परिजन क्रूरता',
  domestic_violence: 'घरेलू हिंसा',
  theft: 'चोरी',
  robbery: 'लूट',
  dacoity: 'डकैती',
  snatching: 'छिनैती',
  criminal_breach_of_trust: 'आपराधिक विश्वासघात',
  cheating_fraud: 'धोखाधड़ी',
  forgery_fake_documents: 'कूटरचना',
  criminal_trespass_housebreaking: 'सेंधमारी',
  cyber_crime: 'साइबर अपराध',
  ndps: 'एनडीपीएस',
  arms_act: 'आयुध अधिनियम',
  sc_st_act: 'SC/ST एक्ट',
  road_accident: 'सड़क दुर्घटना',
  rioting_unlawful_assembly: 'दंगा',
  criminal_intimidation_extortion: 'धमकी / वसूली',
};

export function crimeShortName(id: string): string {
  return CRIME_SHORT[String(id ?? '').trim().toLowerCase()] ?? '';
}

/** Card pills: distinct crime types in item order; `all` when the item covers every crime type (total ≥ 1); first `max` shown, `more` = the rest. */
export function itemCrimePills(ids: readonly string[], total: number, max = 6): { all: boolean; shown: string[]; more: string[] } {
  const uniq = [...new Set(ids.map((x) => String(x ?? '').trim()).filter(Boolean))];
  if (total > 0 && uniq.length >= total) return { all: true, shown: [], more: [] };
  return { all: false, shown: uniq.slice(0, max), more: uniq.slice(max) };
}

/** Crime types used by the items, most items first (then by id); each item counted once per type. */
export function crimeTypeCounts(items: readonly { pairs: readonly { crimeType: string }[] }[]): { id: string; count: number }[] {
  const m = new Map<string, number>();
  for (const it of items) {
    for (const id of new Set(it.pairs.map((p) => String(p.crimeType ?? '').trim()).filter(Boolean))) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return [...m.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/** Items of one crime type (null = all). */
export function itemsOfCrime<T extends { pairs: readonly { crimeType: string }[] }>(items: readonly T[], crime: string | null): T[] {
  return crime ? items.filter((i) => i.pairs.some((p) => p.crimeType === crime)) : items.slice();
}
