/**
 * ज्ञानकोष "चेकलिस्ट आइटम" screen — the new look (owner approved the sample of 8 ideas): priority pills with counts,
 * crime-type dropdown in groups, phase sections ① प्रारम्भिक ② विवेचना ③ समापन ④ अन्य with their own step numbers, and a
 * "📄 प्रारूप भरें" link for steps that have a format in the app. Pure — tests scripts/test_checklist_view.ts.
 */

export type PriorityKind = 'MANDATORY' | 'CONDITIONAL' | 'RECOMMENDED';
export const PRIORITY_KINDS: readonly PriorityKind[] = ['MANDATORY', 'CONDITIONAL', 'RECOMMENDED'];
export const PRIORITY_LABEL: Record<PriorityKind, string> = {
  MANDATORY: 'अनिवार्य',
  CONDITIONAL: 'परिस्थिति अनुसार',
  RECOMMENDED: 'सुझाव',
};

/** The item's priority; anything else (user items without one) → ''. */
export function priorityOf(p: unknown): PriorityKind | '' {
  const v = String(p ?? '').trim().toUpperCase();
  return (PRIORITY_KINDS as readonly string[]).includes(v) ? (v as PriorityKind) : '';
}

export function priorityCounts(items: readonly { priority?: string | null }[]): Record<PriorityKind, number> {
  const out: Record<PriorityKind, number> = { MANDATORY: 0, CONDITIONAL: 0, RECOMMENDED: 0 };
  for (const it of items) {
    const k = priorityOf(it.priority);
    if (k) out[k] += 1;
  }
  return out;
}

/** Crime types in the dropdown, grouped (owner chose C). Ids not listed land in "अन्य". */
export const CRIME_GROUPS: readonly { title: string; ids: readonly string[] }[] = [
  { title: 'शरीर सम्बन्धी', ids: ['murder', 'attempt_to_murder', 'culpable_homicide', 'death_by_negligence', 'hurt_grievous_hurt', 'assault_criminal_force', 'road_accident'] },
  { title: 'महिला व बच्चे', ids: ['rape', 'rape_gang_rape', 'sexual_harassment', 'pocso_sexual_assault', 'dowry_death', 'cruelty_husband_relatives', 'domestic_violence', 'kidnapping_abduction', 'human_trafficking_unlawful_compulsory_labour'] },
  { title: 'सम्पत्ति', ids: ['theft', 'robbery', 'dacoity', 'snatching', 'criminal_breach_of_trust', 'cheating_fraud', 'forgery_fake_documents', 'criminal_trespass_housebreaking', 'cyber_crime'] },
  { title: 'विशेष अधिनियम व अन्य', ids: ['ndps', 'arms_act', 'sc_st_act', 'rioting_unlawful_assembly', 'criminal_intimidation_extortion'] },
];

/** The crimes (with counts) split into the groups above, keeping the group's own order; leftovers → "अन्य"; empty groups dropped. */
export function groupCrimes<T extends { id: string }>(crimes: readonly T[]): { title: string; items: T[] }[] {
  const byId = new Map(crimes.map((c) => [c.id, c]));
  const used = new Set<string>();
  const out: { title: string; items: T[] }[] = [];
  for (const g of CRIME_GROUPS) {
    const items = g.ids.map((id) => byId.get(id)).filter((c): c is T => !!c);
    items.forEach((c) => used.add(c.id));
    if (items.length) out.push({ title: g.title, items });
  }
  const rest = crimes.filter((c) => !used.has(c.id));
  if (rest.length) out.push({ title: 'अन्य', items: rest });
  return out;
}

export const PHASES: readonly { key: string; num: string; title: string }[] = [
  { key: 'IMMEDIATE', num: '①', title: 'प्रारम्भिक कार्यवाही' },
  { key: 'INVESTIGATION', num: '②', title: 'विवेचना' },
  { key: 'CLOSURE', num: '③', title: 'समापन' },
  { key: '', num: '④', title: 'अन्य काम' },
];

type ViewItem = { id: string; task_name: string; priority?: string | null; phase?: string | null; sort_order?: number | null };

export type ChecklistRow<T> =
  | { kind: 'head'; key: string; num: string; title: string; count: number }
  | { kind: 'item'; key: string; item: T; step: number };

const PRI_RANK: Record<string, number> = { MANDATORY: 0, CONDITIONAL: 1, RECOMMENDED: 2, '': 3 };

/**
 * List rows. No crime chosen → the items as they are (step 0 = no number). A crime chosen → one head per phase that has
 * items, then its items numbered 1… (playbook order = sort_order; the phase-less "अन्य" part: अनिवार्य first, then by name).
 * `pf` = priority filter ('' = all).
 */
export function checklistRows<T extends ViewItem>(items: readonly T[], crime: string | null, pf: PriorityKind | ''): ChecklistRow<T>[] {
  const list = pf ? items.filter((i) => priorityOf(i.priority) === pf) : items.slice();
  if (!crime) return list.map((item) => ({ kind: 'item', key: item.id, item, step: 0 }));
  const rows: ChecklistRow<T>[] = [];
  for (const ph of PHASES) {
    const part = list.filter((i) => {
      const p = String(i.phase ?? '').trim().toUpperCase();
      return ph.key ? p === ph.key : !PHASES.some((x) => x.key && x.key === p);
    });
    if (!part.length) continue;
    part.sort((a, b) => ph.key
      ? (Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)) || a.task_name.localeCompare(b.task_name)
      : (PRI_RANK[priorityOf(a.priority)] - PRI_RANK[priorityOf(b.priority)]) || a.task_name.localeCompare(b.task_name));
    rows.push({ kind: 'head', key: `head-${ph.key || 'other'}`, num: ph.num, title: ph.title, count: part.length });
    part.forEach((item, i) => rows.push({ kind: 'item', key: item.id, item, step: i + 1 }));
  }
  return rows;
}

/** Steps that have a format in the app (by playbook step_code). The item's own auto_generate_format_id wins. */
export const STEP_FORMATS: Record<string, { id: string; label: string }> = {
  MUR_INQUEST: { id: 'sys-fmt-cd-panchayatnama-pm-avlokan', label: 'पंचायतनामा / PM अवलोकन' },
  RTA_PM_DEATH: { id: 'sys-fmt-cd-panchayatnama-pm-avlokan', label: 'पंचायतनामा / PM अवलोकन' },
  ABS_INQUEST_PM: { id: 'sys-fmt-cd-panchayatnama-pm-avlokan', label: 'पंचायतनामा / PM अवलोकन' },
  CHM_INQUEST_PM: { id: 'sys-fmt-cd-panchayatnama-pm-avlokan', label: 'पंचायतनामा / PM अवलोकन' },
  DWD_INQUEST_SDM: { id: 'sys-fmt-cd-panchayatnama-pm-avlokan', label: 'पंचायतनामा / PM अवलोकन' },
  MUR_PM_SEND: { id: 'sys-fmt-postmortem-33', label: 'फार्म 33 (PM पत्र)' },
  MUR_SITE_PLAN: { id: 'sys-fmt-cd-nirikshan-ghatnasthal', label: 'निरीक्षण घटना स्थल' },
  COM_SITE_PLAN: { id: 'sys-fmt-cd-nirikshan-ghatnasthal', label: 'निरीक्षण घटना स्थल' },
  COM_MLC: { id: 'sys-fmt-cd-medical-avlokan', label: 'मेडिकल अवलोकन' },
  ATM_MLC: { id: 'sys-fmt-cd-medical-avlokan', label: 'मेडिकल अवलोकन' },
  RTA_MECH_INSPECT: { id: 'sys-fmt-vehicle-technical-inspection', label: 'वाहन तकनीकी निरीक्षण' },
};

export function stepFormatOf(item: { step_code?: string | null; auto_generate_format_id?: string | null }): { id: string; label: string } | null {
  const own = String(item.auto_generate_format_id ?? '').trim();
  if (own) return { id: own, label: '' };
  return STEP_FORMATS[String(item.step_code ?? '').trim()] ?? null;
}
