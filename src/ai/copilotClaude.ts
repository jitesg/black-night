/**
 * 🤖 AI सहायक → Claude, through the Supabase Edge Function ai-copilot (docs/office-app/functions/ai-copilot/).
 * The Claude key lives only in that function's secret; the phone sends the question, the safe context
 * (copilotSafeContext.ts) and the last chat turns, with its anonymous Supabase session.
 * Throws an Error with a short Hindi reason — AIProviderManager turns it into the offline answer + "⚠ …".
 */
import { ensureSession, officeClient } from '@/office/officeApi';

const REASONS: Record<string, string> = {
  limit: 'आज की AI सीमा पूरी हो गई',
  busy: 'AI अभी व्यस्त है',
  too_long: 'सवाल बहुत लंबा है (2000 अक्षर तक)',
  refused: 'AI ने यह सवाल नहीं लिया',
  network: 'इंटरनेट / सर्वर से जवाब नहीं मिला',
  config: 'Supabase में Claude key (ANTHROPIC_API_KEY) नहीं मिली',
  quota_check: 'Supabase में SQL 005_ai_usage.sql नहीं चला',
  key: 'Claude key गलत है या उसमें पैसे नहीं',
  auth: 'फ़ोन का Supabase login नहीं हुआ',
  api: 'Claude सर्वर से गड़बड़ जवाब',
  bad_output: 'AI का जवाब खाली आया',
  empty: 'सवाल खाली है',
  not_found: 'Supabase में ai-copilot function नहीं मिला — deploy करें',
};

export interface ClaudeAsk {
  prompt: string;
  context: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  timeoutMs?: number;
}

export async function askClaude(r: ClaudeAsk): Promise<string> {
  const fail = (code: string): never => {
    throw new Error(REASONS[code] ?? `Claude से जवाब नहीं मिला (${code})`);
  };
  try {
    await ensureSession();
  } catch {
    fail('auth');
  }
  const call = officeClient().functions.invoke('ai-copilot', {
    body: {
      prompt: r.prompt.slice(0, 2000),
      context: r.context,
      history: (r.history ?? []).slice(-6).map((t) => ({ role: t.role, content: t.content.slice(0, 3000) })),
    },
  });
  const timer = new Promise<'timeout'>((res) => setTimeout(() => res('timeout'), r.timeoutMs ?? 50_000));
  let res: Awaited<typeof call> | 'timeout';
  try {
    res = await Promise.race([call, timer]);
  } catch {
    return fail('network');
  }
  if (res === 'timeout') return fail('network');
  if (res.error) {
    let code = 'network';
    try {
      const ctx = (res.error as { context?: { status?: number; json?: () => Promise<unknown> } }).context;
      if (ctx?.status === 404) code = 'not_found';
      else if (ctx?.status) code = `http_${ctx.status}`;
      const body = ctx?.json ? ((await ctx.json()) as { error?: unknown }) : null;
      if (body && typeof body.error === 'string') code = body.error;
    } catch { /* keep the status code */ }
    return fail(code);
  }
  const body = res.data as { ok?: unknown; text?: unknown } | null;
  const text = body && body.ok === true && typeof body.text === 'string' ? body.text.trim() : '';
  return text || fail('bad_output');
}
