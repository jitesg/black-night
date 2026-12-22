/**
 * AI GD लेखक — asks the Supabase Edge Function ai-gd-writer (docs/office-app/functions/) to write the GD entry.
 * The Claude key lives only in that function's secret; the phone sends the rough text, the officer's settings, the guide parts of
 * the chosen type (assets/gd-ai/gd_guide.json) and an open रवानगी, with its anonymous Supabase session.
 * Any problem → data null + a short Hindi reason (there is no no-AI writer: the officer can still write the GD by hand).
 */
import { ensureSession, officeClient } from '@/office/officeApi';
import { cleanGdAnswer, guideFor, pickSamples, type GdAiAnswer, type GdAiEntry, type GdAiKind, type GdSample } from './gdAi';

const GUIDE = require('../../assets/gd-ai/gd_guide.json') as { sections: Record<string, string> };
// the app's own GD samples (ⓘ notes) + the owner's approved templates — the 3 closest go along (scripts/gd_ai/build_samples.py)
const SAMPLES = (require('../../assets/gd-ai/gd_samples.json') as { samples: GdSample[] }).samples;

export interface GdAiResult { data: GdAiAnswer | null; reason: string }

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
  empty: 'GD का प्रकार या बात खाली है',
  not_found: 'Supabase में ai-gd-writer function नहीं मिला — deploy करें',
};

export interface GdAiOfficer { rank: string; name: string; thana: string; district: string }

export interface GdAiRequest {
  kind: GdAiKind;
  text: string;
  officer: GdAiOfficer;
  /** plain text of the open रवानगी GD ('' = none) */
  openRawangi?: string;
  /** "🔄 दोबारा लिखवाएँ": what to correct in `previous` */
  fix?: string;
  previous?: readonly GdAiEntry[];
}

const TIMEOUT_MS = 90_000;

export async function aiWriteGd(r: GdAiRequest): Promise<GdAiResult> {
  const fallback = (code: string): GdAiResult => ({ data: null, reason: REASONS[code] ?? (code ? `AI से जवाब नहीं मिला (${code})` : 'AI के जवाब में कोई GD नहीं थी') });
  try {
    await ensureSession();
    const fix = r.fix?.trim() ?? '';
    const call = officeClient().functions.invoke('ai-gd-writer', {
      body: {
        kind: r.kind,
        text: r.text,
        officer: r.officer,
        guide: guideFor(r.kind, GUIDE.sections),
        samples: pickSamples(r.kind, r.text, SAMPLES) || undefined,
        openRawangi: r.openRawangi?.slice(0, 1500) || undefined,
        ...(fix ? { fix, previous: r.previous ?? [] } : {}),
      },
    });
    const timer = new Promise<'timeout'>((res) => setTimeout(() => res('timeout'), TIMEOUT_MS));
    const res = await Promise.race([call, timer]);
    if (res === 'timeout') return fallback('network');
    if (res.error) {
      let code = 'network';
      try {
        const ctx = (res.error as { context?: { status?: number; json?: () => Promise<unknown> } }).context;
        if (ctx?.status === 404) code = 'not_found';
        else if (ctx?.status) code = `http_${ctx.status}`;
        const body = ctx?.json ? ((await ctx.json()) as { error?: unknown }) : null;
        if (body && typeof body.error === 'string') code = body.error;
      } catch { /* keep the status code */ }
      return fallback(code);
    }
    const body = res.data as { ok?: unknown; data?: unknown } | null;
    const data = body && body.ok === true ? cleanGdAnswer(body.data) : null;
    return data ? { data, reason: '' } : fallback('');
  } catch {
    return fallback('network');
  }
}
