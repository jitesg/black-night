/**
 * स्मार्ट चालानी — asks the Supabase Edge Function ai-chalani-extract (docs/office-app/functions/) to split the rough text (+ write the
 * विवाद का विवरण), and `aiRewriteVivran` to write only that विवरण again with the officer's change.
 * The Claude key lives only in that function's secret; the phone sends just the text with its anonymous Supabase session.
 * Any problem (no internet, daily limit, server error, odd answer) → null + a short Hindi reason; the screen then uses the
 * app's own splitter (ruleExtract), so a चालानी is always made.
 */
import { ensureSession, officeClient } from '@/office/officeApi';
import { cleanAiExtract, cleanVivran, type ChalaniExtract, type ChalaniSource } from './smartChalani';

export interface AiSplit { data: ChalaniExtract | null; reason: string }

const REASONS: Record<string, string> = {
  limit: 'आज की AI सीमा पूरी हो गई',
  busy: 'AI अभी व्यस्त है',
  too_long: 'text बहुत लंबा है (2000 अक्षर तक)',
  refused: 'AI ने यह text नहीं लिया',
  network: 'इंटरनेट / सर्वर से जवाब नहीं मिला',
  config: 'Supabase में Claude key (ANTHROPIC_API_KEY) नहीं मिली',
  quota_check: 'Supabase में SQL 005_ai_usage.sql नहीं चला',
  key: 'Claude key गलत है या उसमें पैसे नहीं',
  auth: 'फ़ोन का Supabase login नहीं हुआ',
  api: 'Claude सर्वर से गड़बड़ जवाब',
  bad_output: 'AI का जवाब अधूरा आया',
  not_found: 'Supabase में ai-chalani-extract function नहीं मिला',
  old_function: 'Supabase का ai-chalani-extract पुराना है — नया index.ts deploy करें',
};

export interface AiSplitOptions {
  /** the चालानी type the officer chose */
  source?: ChalaniSource;
  /** "🔄 दोबारा लिखवाएँ": what to correct in `previous` */
  fix?: string;
  previous?: ChalaniExtract;
  /** विवाद-विवरण samples from the officer's saved चालानियाँ (pickVivranSamples, names masked) — the AI writes `vivran` in that style */
  samples?: string;
}

const TIMEOUT_MS = 30_000;

export async function aiSplitChalani(text: string, opts: AiSplitOptions = {}): Promise<AiSplit> {
  // unknown code → shown as is, so the owner can tell what went wrong
  const fallback = (code: string): AiSplit => ({ data: null, reason: REASONS[code] ?? (code ? `AI से जवाब नहीं मिला (${code})` : 'AI के जवाब में कोई नाम नहीं था') });
  try {
    await ensureSession();
    const fix = opts.fix?.trim() ?? '';
    const call = officeClient().functions.invoke('ai-chalani-extract', {
      body: { text, source: opts.source, samples: opts.samples || undefined, ...(fix ? { fix, previous: opts.previous } : {}) },
    });
    const timer = new Promise<'timeout'>((res) => setTimeout(() => res('timeout'), TIMEOUT_MS));
    const res = await Promise.race([call, timer]);
    if (res === 'timeout') return fallback('network');
    if (res.error) return fallback(await errorCode(res.error));
    const body = res.data as { ok?: unknown; v?: unknown; data?: unknown } | null;
    // a fix needs the new function (v 2); the old one would only split the text again
    if (fix && body?.ok === true && !(typeof body.v === 'number' && body.v >= 2)) return fallback('old_function');
    const data = body && body.ok === true ? cleanAiExtract(body.data) : null;
    return data ? { data, reason: '' } : fallback('');
  } catch {
    return fallback('network');
  }
}

/** non-2xx: the function answers { ok: false, error: '<code>' } */
async function errorCode(error: unknown): Promise<string> {
  let code = 'network';
  try {
    const ctx = (error as { context?: { status?: number; json?: () => Promise<unknown> } }).context;
    if (ctx?.status === 404) code = 'not_found';
    else if (ctx?.status) code = `http_${ctx.status}`;
    const body = ctx?.json ? ((await ctx.json()) as { error?: unknown }) : null;
    if (body && typeof body.error === 'string') code = body.error;
  } catch { /* keep the status code */ }
  return code;
}

export interface AiVivran { vivran: string; reason: string }

/**
 * "✏️ विवरण दोबारा लिखवाएँ" (owner, 2A): only the विवाद का विवरण is written again with the officer's change — the people and the
 * legal letters stay as they are. '' + a Hindi reason on any problem (the screen keeps the old विवरण).
 */
export async function aiRewriteVivran(a: {
  text: string; source: ChalaniSource; vivran: string; fix: string; samples?: string;
}): Promise<AiVivran> {
  const fail = (code: string): AiVivran => ({ vivran: '', reason: REASONS[code] ?? (code ? `AI से जवाब नहीं मिला (${code})` : 'AI का जवाब अधूरा आया') });
  try {
    await ensureSession();
    const call = officeClient().functions.invoke('ai-chalani-extract', {
      body: { mode: 'vivran', text: a.text, source: a.source, vivran: a.vivran, fix: a.fix, samples: a.samples || undefined },
    });
    const timer = new Promise<'timeout'>((res) => setTimeout(() => res('timeout'), TIMEOUT_MS));
    const res = await Promise.race([call, timer]);
    if (res === 'timeout') return fail('network');
    if (res.error) return fail(await errorCode(res.error));
    const body = res.data as { ok?: unknown; v?: unknown; vivran?: unknown } | null;
    if (body?.ok === true && !(typeof body.v === 'number' && body.v >= 3)) return fail('old_function');
    const vivran = body?.ok === true ? cleanVivran(body.vivran) : '';
    return vivran ? { vivran, reason: '' } : fail('');
  } catch {
    return fail('network');
  }
}
