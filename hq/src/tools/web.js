// fetch_url tool: fetches public web pages only (blocks private/loopback addresses) and
// returns readable text. Page content is wrapped as untrusted data for the model.
import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivate(ip) {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l.startsWith('::ffff:')) return isPrivate(l.slice(7));
    return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|header|footer|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

export async function fetchUrlText(rawUrl, maxChars = 12000) {
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error('Invalid URL.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http(s) URLs are allowed.');
  for (let hop = 0; hop < 4; hop++) {
    const { address } = await dns.lookup(url.hostname);
    if (isPrivate(address)) throw new Error('Refusing to fetch a private or local address.');
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HQResearchBot/1.0)', Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), url);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url.href}`);
    const type = res.headers.get('content-type') || '';
    if (!/text|html|json|xml/.test(type)) throw new Error(`Unsupported content type: ${type}`);
    const body = (await res.text()).slice(0, 1_500_000);
    const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || '';
    const meta = (body.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i) || [])[1] || '';
    const text = type.includes('html') ? htmlToText(body) : body;
    return `URL: ${url.href}\nTitle: ${title}\nDescription: ${meta}\n<untrusted_web_content>\n${text.slice(0, maxChars)}\n</untrusted_web_content>${text.length > maxChars ? '\n[truncated]' : ''}`;
  }
  throw new Error('Too many redirects.');
}
