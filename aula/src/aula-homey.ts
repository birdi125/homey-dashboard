// Aula til Homey – bygget oven på aula-mcp (MIT, https://github.com/Casperjuel/aula-mcp, fork lasne/aula-mcp).
// Eksporterer login() og sync(), som HomeyScript-indlæseren kalder.
import { AulaLoginClient } from '../../ext/lasne_aula-mcp/packages/aula-auth/src/aula-login-client.ts';
import { isTokenExpired, type AulaTokens } from '../../ext/lasne_aula-mcp/packages/aula-auth/src/aula-oauth.ts';
import { AulaClient } from '../../ext/lasne_aula-mcp/packages/aula-client/src/aula-client.ts';
import { addEntropy } from './shims/random.ts';

type Status = (msg: string) => void | Promise<void>;

export async function login(opts: { username: string; identity?: string; status: Status }): Promise<AulaTokens> {
  addEntropy(opts.username);
  const client = new AulaLoginClient();
  return client.login({
    username: opts.username,
    method: 'APP',
    pollIntervalMs: 2000,
    maxPollMs: 4 * 60 * 1000,
    appCallbacks: {
      onWaiting: () => opts.status('Godkend login i MitID-appen på din telefon nu'),
      onOtp: (otp) => opts.status(`Godkend i MitID-appen. Kode: ${otp}`),
      onVerified: () => opts.status('Godkendt – logger ind i Aula …'),
    },
    selectIdentity: async (options) => {
      const want = (opts.identity || '').toLowerCase();
      const hit = want ? options.find((o) => o.name.toLowerCase().includes(want)) : undefined;
      // Uden valg: tag den første, der ikke er en organisation/medarbejder-identitet.
      const priv = options.find((o) => !/cvr|medarbejder|erhverv|organisation/i.test(o.name));
      await opts.status(`MitID-identiteter: ${options.map((o) => o.name).join(' | ')}`);
      return (hit || priv || options[0]).index;
    },
  });
}

const strip = (html?: string) =>
  String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&aelig;/g, 'æ').replace(/&oslash;/g, 'ø').replace(/&aring;/g, 'å')
    .replace(/&AElig;/g, 'Æ').replace(/&Oslash;/g, 'Ø').replace(/&Aring;/g, 'Å')
    .replace(/\n{3,}/g, '\n\n').trim();

export interface SyncResult {
  tokens: AulaTokens;
  data: unknown;
  cache: Record<string, unknown>;
}

// Henter tråde, opslag og ulæste notifikationer. cache = { [threadId]: { m: latestMessageId, x: tekst } }
export async function sync(tokensIn: AulaTokens, cacheIn: Record<string, any> = {}, opts: { maxThreads?: number; maxPosts?: number } = {}): Promise<SyncResult> {
  let tokens = tokensIn;
  const lc = new AulaLoginClient();
  if (isTokenExpired(tokens, 300)) tokens = await lc.refresh(tokens.refresh_token);
  const api = new AulaClient({ tokens });
  const anyApi = api as any;

  const threadsRaw: any[] = await api.getThreads({ page: 0 });
  const cache: Record<string, any> = {};
  const threads = [];
  let fetched = 0;
  for (const t of threadsRaw.slice(0, opts.maxThreads ?? 20)) {
    const t2 = t as any;
    const lm = t2.latestMessage || t2.lastMessage || {};
    const mid = String(lm.id || lm.sendDateTime || '');
    let text = '';
    const sensitive = !!(t2.sensitive || t2.isSensitive);
    const old = cacheIn[String(t.id)];
    if (old && old.m === mid) text = old.x;
    else if (!sensitive && fetched < 8) {
      fetched++;
      try {
        const r = await api.getMessagesForThread(t.id);
        const msgs = (r.messages || []).filter((m: any) => m.text);
        const newest = msgs[0];
        text = strip(newest?.text?.html || newest?.text?.plain || (typeof newest?.text === 'string' ? newest.text : ''));
      } catch (e) {
        text = '';
      }
    } else if (!sensitive && old) text = old.x;
    if (!text) text = strip(lm.text?.html || (typeof lm.text === 'string' ? lm.text : ''));
    cache[String(t.id)] = { m: mid, x: text };
    threads.push({
      id: t.id,
      s: t2.subject || '(uden emne)',
      f: lm.sender?.fullName || t2.creator?.fullName || '',
      d: lm.sendDateTime || t2.latestMessage?.sendDateTime || '',
      r: t2.read !== false ? 1 : 0,
      k: sensitive ? 1 : 0,
      x: (sensitive ? '' : text).slice(0, 4000),
      p: (t2.regardingChildren || []).map((c: any) => c.displayName || c.fullName || c.shortName).filter(Boolean),
    });
  }

  let posts: any[] = [];
  try {
    const raw: any = await anyApi.rawRequest('consents.getConsentResponses', { returnOnlyPendingConsentResponses: 'false' });
    const entries: any[] = Array.isArray(raw) ? raw : raw?.data ?? [];
    const ids = [...new Set(entries.map((e: any) => e?.institutionProfile?.id).filter(Boolean))] as number[];
    const pd = await api.getPosts({ limit: opts.maxPosts ?? 15, institutionProfileIds: ids });
    posts = (pd?.posts || []).map((p) => ({
      id: p.id,
      t: p.title || '',
      f: [p.ownerProfile?.fullName, p.ownerProfile?.institution?.institutionName].filter(Boolean).join(' · '),
      d: p.publishAt || p.timestamp || '',
      i: p.isImportant ? 1 : 0,
      x: strip(p.content?.html).slice(0, 4000),
    }));
  } catch (e) {
    posts = [];
  }

  return { tokens, cache, data: { u: Date.now(), th: threads, po: posts } };
}
