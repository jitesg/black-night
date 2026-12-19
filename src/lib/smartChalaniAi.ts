/**
 * स्मार्ट चालानी — asks the Supabase Edge Function ai-chalani-extract (docs/office-app/functions/) to split the rough text.
 * The Claude key lives only in that function's secret; the phone sends just the text with its anonymous Supabase session.
 * Any problem (no internet, daily limit, server error, odd answer) → null + a short Hindi reason; the screen then uses the
 * app's own splitter (ruleExtract), so a चालानी is always made.
 */
import { ensureSession, officeClient } from '@/office/officeApi';
import { cleanAiExtract, type ChalaniExtract } from './smartChalani';

export interface AiSplit { data: ChalaniExtract | null; reason: string }

const REASONS: Record<string, string> = {
  limit: 'आज की AI सीमा पूरी हो गई',
  busy: 'AI अभी व्यस्त है',
  too_long: 'text बहुत लंबा है (2000 अक्षर तक)',
  refused: 'AI ने यह text नहीं लिया',
  network: 'इंटरनेट / सर्वर से जवाब नहीं मिला',
};

const TIMEOUT_MS = 30_000;

export async function aiSplitChalani(text: string): Promise<AiSplit> {
  const fallback = (code: string): AiSplit => ({ data: null, reason: REASONS[code] ?? 'AI से जवाब नहीं मिला' });
  try {
    await ensureSession();
    const call = officeClient().functions.invoke('ai-chalani-extract', { body: { text } });
    const timer = new Promise<'timeout'>((res) => setTimeout(() => res('timeout'), TIMEOUT_MS));
    const res = await Promise.race([call, timer]);
    if (res === 'timeout') return fallback('network');
    if (res.error) {
      // non-2xx: the function answers { ok: false, error: '<code>' }
      let code = 'network';
      try {
        const ctx = (res.error as { context?: { json?: () => Promise<unknown> } }).context;
        const body = ctx?.json ? ((await ctx.json()) as { error?: unknown }) : null;
        if (body && typeof body.error === 'string') code = body.error;
      } catch { /* keep 'network' */ }
      return fallback(code);
    }
    const body = res.data as { ok?: unknown; data?: unknown } | null;
    const data = body && body.ok === true ? cleanAiExtract(body.data) : null;
    return data ? { data, reason: '' } : fallback('');
  } catch {
    return fallback('network');
  }
}
