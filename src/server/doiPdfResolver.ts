import dns from 'node:dns/promises';
import net from 'node:net';
import pdfParse from 'pdf-parse';

export interface DoiPdfResolutionInput {
  doi?: string;
  pmid?: string;
  abstract?: string;
  title?: string;
  authors?: string;
  journal?: string;
  year?: number | string;
  pageUrl?: string;
}

export interface DoiPdfResolutionResult {
  success: boolean;
  source: 'journal_pdf' | 'unavailable';
  reasonCode?: 'NO_DOI' | 'INVALID_DOI' | 'PAYWALLED_OR_BLOCKED' | 'DOWNLOAD_FAILED';
  message: string;
  doi?: string;
  landingUrl?: string;
  pdfSourceUrl?: string;
  fileName?: string;
  numPages?: number;
  fullTextContent?: string;
  pdfBase64?: string;
  byteLength?: number;
}

const MAX_REDIRECTS = 7;
const STEP_TIMEOUT_MS = 12000;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB HTML/JSON cap
const MAX_PDF_BYTES = 18 * 1024 * 1024; // 18 MB PDF cap

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export function normalizeDoi(rawDoi?: string): string | null {
  if (!rawDoi) return null;
  let clean = String(rawDoi).trim();
  if (!clean) return null;
  clean = clean
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[\s.,;>)\]]+$/, '')
    .trim();

  // Standard DOI pattern: 10.<registrant>/<suffix>
  if (/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/i.test(clean)) {
    return clean;
  }

  // Extract inline DOI from noisy strings like "10.1000/xyz (published)"
  const inlineMatch = clean.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/i);
  if (inlineMatch?.[1]) {
    return inlineMatch[1].replace(/[.,;>)\]]+$/, '');
  }
  return null;
}

function extractDoiFromTextBlob(...texts: Array<string | undefined>): string | null {
  for (const text of texts) {
    if (!text) continue;
    const match = text.match(/\b(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s"'<>\]\)]+)/i);
    if (match?.[1]) {
      const normalized = normalizeDoi(match[1]);
      if (normalized) return normalized;
    }
  }
  return null;
}

function normalizeTitleTokens(str: string): string[] {
  return (str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function isStrongTitleMatch(candidateTitle?: string, expectedTitle?: string): boolean {
  const a = normalizeTitleTokens(candidateTitle || '');
  const b = normalizeTitleTokens(expectedTitle || '');
  if (a.length < 3 || b.length < 3) return false;
  const setA = new Set(a);
  const setB = new Set(b);
  let overlap = 0;
  for (const tok of setB) {
    if (setA.has(tok)) overlap++;
  }
  const ratio = overlap / Math.max(setA.size, setB.size);
  return ratio >= 0.72;
}

function isPrivateOrReservedIp(ip: string): boolean {
  let cleanIp = ip.trim().toLowerCase();
  if (cleanIp.startsWith('::ffff:')) {
    cleanIp = cleanIp.slice(7);
  }

  const version = net.isIP(cleanIp);
  if (version === 4) {
    const parts = cleanIp.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (version === 6) {
    if (cleanIp === '::' || cleanIp === '::1') return true;
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) return true; // ULA fc00::/7
    if (
      cleanIp.startsWith('fe8') ||
      cleanIp.startsWith('fe9') ||
      cleanIp.startsWith('fea') ||
      cleanIp.startsWith('feb')
    ) {
      return true; // Link-local fe80::/10
    }
    if (cleanIp.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Disallowed URL scheme: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URL are not allowed');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error(`Disallowed internal host: ${host}`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`Disallowed private IP address: ${host}`);
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved || resolved.length === 0) {
    throw new Error(`DNS resolution returned no addresses for ${host}`);
  }
  for (const entry of resolved) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error(`Host ${host} resolved to disallowed private IP`);
    }
  }

  return parsed;
}

async function readBufferWithLimit(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLen = response.headers.get('content-length');
  if (contentLen) {
    const declared = Number(contentLen);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      throw new Error(`Response exceeded max allowed size (${maxBytes} bytes)`);
    }
  }

  if (!response.body) {
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(`Response exceeded max allowed size (${maxBytes} bytes)`);
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        throw new Error(`Response exceeded max allowed size (${maxBytes} bytes)`);
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c)), total);
}

interface SafeFetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  contentDisposition: string;
  buffer: Buffer;
  cookies: string;
}

async function safeFetchWithValidatedRedirects(
  startUrl: string,
  options: {
    accept?: string;
    referer?: string;
    cookies?: string;
    maxBytes?: number;
    timeoutMs?: number;
  } = {}
): Promise<SafeFetchResult> {
  let currentUrl = startUrl;
  let cookieJar = options.cookies || '';
  const maxBytes = options.maxBytes ?? MAX_HTML_BYTES;
  const timeoutMs = options.timeoutMs ?? STEP_TIMEOUT_MS;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Accept:
          options.accept ||
          'text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': options.accept?.includes('application/pdf') ? 'embed' : 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': options.referer ? 'same-origin' : 'none',
      };
      if (options.referer) {
        headers.Referer = options.referer;
      }
      if (cookieJar) {
        headers.Cookie = cookieJar;
      }

      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });

      const setCookie = response.headers.get('set-cookie');
      if (setCookie) {
        const kv = setCookie
          .split(/,(?=[^;]+=[^;]+)/)
          .map((c) => c.split(';')[0].trim())
          .filter(Boolean);
        if (kv.length > 0) {
          cookieJar = cookieJar ? `${cookieJar}; ${kv.join('; ')}` : kv.join('; ');
        }
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`Redirect (${response.status}) missing Location header`);
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      const buffer = await readBufferWithLimit(response, maxBytes);
      return {
        finalUrl: safeUrl.toString(),
        status: response.status,
        contentType: (response.headers.get('content-type') || '').toLowerCase(),
        contentDisposition: response.headers.get('content-disposition') || '',
        buffer,
        cookies: cookieJar,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Exceeded maximum redirect hops');
}

function isPdfBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 8) return false;
  // Allow optional BOM or leading whitespace before %PDF-
  const head = buf.subarray(0, 128).toString('ascii');
  return head.includes('%PDF-');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\\\//g, '/')
    .trim();
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tagAttrs: string, attrName: string): string | undefined {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tagAttrs.match(re);
  const raw = m?.[1] ?? m?.[2] ?? m?.[3];
  return raw ? decodeHtmlEntities(raw) : undefined;
}

function extractEmbeddedPdfViewerTarget(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl, 'https://example.org');
    for (const key of ['file', 'pdf', 'pdfUrl', 'url', 'src', 'doc']) {
      const val = parsed.searchParams.get(key);
      if (val && (/\.pdf/i.test(val) || /^https?:\/\//i.test(val) || val.startsWith('/'))) {
        return val;
      }
    }
    if (parsed.hash && parsed.hash.includes('file=')) {
      const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
      const val = hashParams.get('file');
      if (val) return val;
    }
  } catch {
    // ignore
  }
  return undefined;
}

function extractHtmlRedirectUrl(html: string, currentUrl: string): string | null {
  if (!html || html.length > 250000) return null;

  // 1. <meta http-equiv="refresh" content="0;url=...">
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    if (/http-equiv\s*=\s*["']?refresh["']?/i.test(tag)) {
      const content = extractAttr(tag, 'content') || '';
      const urlMatch = content.match(/url\s*=\s*["']?([^"';\s>]+)["']?/i);
      if (urlMatch?.[1]) {
        try {
          const resolved = new URL(decodeHtmlEntities(urlMatch[1]), currentUrl).toString();
          if (resolved !== currentUrl && (resolved.startsWith('http://') || resolved.startsWith('https://'))) {
            return resolved;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // 2. Elsevier LinkingHub / publisher hidden redirectURL input
  const redirectInputMatch =
    html.match(/<input\b[^>]*(?:id|name)\s*=\s*["']redirectURL["'][^>]*value\s*=\s*["']([^"']+)["']/i) ||
    html.match(/<input\b[^>]*value\s*=\s*["']([^"']+)["'][^>]*(?:id|name)\s*=\s*["']redirectURL["']/i);
  if (redirectInputMatch?.[1]) {
    let rawVal = decodeHtmlEntities(redirectInputMatch[1]);
    if (/^https?%3A/i.test(rawVal)) {
      try {
        rawVal = decodeURIComponent(rawVal);
      } catch {
        // ignore
      }
    }
    try {
      const resolved = new URL(rawVal, currentUrl).toString();
      if (resolved !== currentUrl && (resolved.startsWith('http://') || resolved.startsWith('https://'))) {
        return resolved;
      }
    } catch {
      // ignore
    }
  }

  // 3. Lightweight JS redirect stubs (e.g., window.location = "..." on stub pages)
  if (html.length < 30000) {
    const jsMatch =
      html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)["']/i) ||
      html.match(/window\.location\.replace\(\s*["']([^"']+)["']\s*\)/i);
    if (jsMatch?.[1]) {
      let target = decodeHtmlEntities(jsMatch[1]);
      if (/^https?%3A/i.test(target)) {
        try {
          target = decodeURIComponent(target);
        } catch {
          // ignore
        }
      }
      try {
        const resolved = new URL(target, currentUrl).toString();
        if (resolved !== currentUrl && (resolved.startsWith('http://') || resolved.startsWith('https://'))) {
          return resolved;
        }
      } catch {
        // ignore
      }
    }
  }

  return null;
}

async function fetchWithHtmlRedirectResolution(
  startUrl: string,
  options: {
    accept?: string;
    referer?: string;
    cookies?: string;
    maxBytes?: number;
    timeoutMs?: number;
  } = {}
): Promise<SafeFetchResult> {
  let res = await safeFetchWithValidatedRedirects(startUrl, options);
  let visited = new Set<string>([res.finalUrl]);

  for (let hop = 0; hop < 3; hop++) {
    if (isPdfBuffer(res.buffer)) return res;
    const looksHtml =
      res.contentType.includes('text/html') ||
      res.contentType.includes('xhtml') ||
      (res.buffer.length < 200000 && /<(?:html|meta|head|body)/i.test(res.buffer.subarray(0, 1024).toString('utf8')));
    if (!looksHtml) return res;

    const html = res.buffer.toString('utf8');
    const nextUrl = extractHtmlRedirectUrl(html, res.finalUrl);
    if (!nextUrl || visited.has(nextUrl)) return res;
    visited.add(nextUrl);

    res = await safeFetchWithValidatedRedirects(nextUrl, {
      ...options,
      referer: res.finalUrl,
      cookies: res.cookies || options.cookies,
    });
  }

  return res;
}

function extractMetaTagUrls(html: string, metaNames: string[]): string[] {
  const found: string[] = [];
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const nameMatch = tag.match(/\bname\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i);
    if (nameMatch && contentMatch) {
      const name = nameMatch[1].toLowerCase().trim();
      if (metaNames.includes(name)) {
        found.push(decodeHtmlEntities(contentMatch[1]));
      }
    }
  }
  return found;
}

export function extractPdfCandidatesFromHtml(html: string, landingUrl: string, cleanDoi: string): string[] {
  const priorityCandidates: string[] = [];
  const secondaryCandidates: string[] = [];
  const seen = new Set<string>();

  const isJunkLinkTextOrUrl = (text: string, url: string): boolean => {
    const combined = `${text} ${url}`.toLowerCase();
    return /\b(supplement|supplementary|supporting[\s_-]*info|appendix|erratum|corrigendum|reprint|permissions|citation|bibtex|ris\b|endnote|privacy|cookie|terms[\s_-]*of[\s_-]*use|copyright|author[\s_-]*guide|instructions|brochure|flyer)\b/.test(
      combined
    );
  };

  const addCandidate = (raw?: string, highPriority = false) => {
    if (!raw) return;
    const trimmed = decodeHtmlEntities(raw);
    if (
      !trimmed ||
      trimmed.startsWith('javascript:') ||
      trimmed.startsWith('mailto:') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('data:')
    ) {
      return;
    }
    try {
      const resolved = new URL(trimmed, landingUrl).toString();
      if ((resolved.startsWith('http://') || resolved.startsWith('https://')) && !seen.has(resolved)) {
        seen.add(resolved);
        if (highPriority) {
          priorityCandidates.push(resolved);
        } else {
          secondaryCandidates.push(resolved);
        }

        const embeddedTarget = extractEmbeddedPdfViewerTarget(resolved);
        if (embeddedTarget) {
          addCandidate(embeddedTarget, true);
        }
      }
    } catch {
      // ignore invalid URL
    }
  };

  // 1. Standard Highwire / Google Scholar citation PDF tags (highest reliability)
  const metaPdfUrls = extractMetaTagUrls(html, [
    'citation_pdf_url',
    'bepress_citation_pdf_url',
    'eprints.document_url',
    'wkhealth_pdf_url',
  ]);
  metaPdfUrls.forEach((u) => addCandidate(u, true));

  // 2. <link rel="alternate" type="application/pdf" href="...">
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    if (/application\/pdf/i.test(tag)) {
      const href = extractAttr(tag, 'href');
      if (href) addCandidate(href, true);
    }
  }

  // 3. Explicit "PDF" buttons/links inside the webpage (<a> and <button> elements)
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let anchorMatch: RegExpExecArray | null;
  while ((anchorMatch = anchorRegex.exec(html)) !== null) {
    const attrs = anchorMatch[1] || '';
    const innerText = stripHtmlTags(anchorMatch[2] || '');
    const href = extractAttr(attrs, 'href');
    const dataPdfUrl =
      extractAttr(attrs, 'data-pdf-url') ||
      extractAttr(attrs, 'data-download-url') ||
      extractAttr(attrs, 'data-url') ||
      extractAttr(attrs, 'data-href');
    const labelText = [
      innerText,
      extractAttr(attrs, 'aria-label') || '',
      extractAttr(attrs, 'title') || '',
      extractAttr(attrs, 'data-track-action') || '',
      extractAttr(attrs, 'data-action') || '',
      extractAttr(attrs, 'class') || '',
      extractAttr(attrs, 'id') || '',
    ]
      .join(' ')
      .trim();

    const looksLikePdfOption =
      /\b(download\s*pdf|view\s*pdf|full[\s-]*text\s*pdf|article\s*pdf|get\s*pdf|open\s*pdf|read\s*pdf|pdf\s*download|pdf\s*version|save\s*pdf|pdf)\b/i.test(
        labelText
      ) ||
      /obj_galley_link|article-pdf|pdfdirect|c-pdf-download|show-pdf|pdf-link|btn-pdf|download-pdf/i.test(attrs);

    if (looksLikePdfOption) {
      const candidateUrl = dataPdfUrl || href;
      if (candidateUrl && !isJunkLinkTextOrUrl(labelText, candidateUrl)) {
        const strongMatch =
          /\b(download\s*pdf|view\s*pdf|full[\s-]*text\s*pdf|article\s*pdf|get\s*pdf|pdf)\b/i.test(
            `${innerText} ${extractAttr(attrs, 'aria-label') || ''} ${extractAttr(attrs, 'title') || ''}`
          );
        addCandidate(candidateUrl, strongMatch);
        if (href && dataPdfUrl && href !== dataPdfUrl) {
          addCandidate(href, false);
        }
      }
    }
  }

  const buttonRegex = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let btnMatch: RegExpExecArray | null;
  while ((btnMatch = buttonRegex.exec(html)) !== null) {
    const attrs = btnMatch[1] || '';
    const innerText = stripHtmlTags(btnMatch[2] || '');
    const labelText = [
      innerText,
      extractAttr(attrs, 'aria-label') || '',
      extractAttr(attrs, 'title') || '',
      extractAttr(attrs, 'class') || '',
    ].join(' ');
    if (/\bpdf\b/i.test(labelText)) {
      const dataUrl =
        extractAttr(attrs, 'data-pdf-url') ||
        extractAttr(attrs, 'data-download-url') ||
        extractAttr(attrs, 'data-url') ||
        extractAttr(attrs, 'data-href');
      if (dataUrl && !isJunkLinkTextOrUrl(labelText, dataUrl)) {
        addCandidate(dataUrl, true);
      }
      const onclick = extractAttr(attrs, 'onclick') || '';
      const onclickUrl = onclick.match(/['"]((?:https?:\/\/|\/)[^'"]+)['"]/i)?.[1];
      if (onclickUrl && !isJunkLinkTextOrUrl(labelText, onclickUrl)) {
        addCandidate(onclickUrl, false);
      }
    }
  }

  // 4. Embedded PDF viewers: <iframe>, <embed>, <object>
  const embedTags = html.match(/<(?:iframe|embed|object)\b[^>]*>/gi) || [];
  for (const tag of embedTags) {
    const src = extractAttr(tag, 'src') || extractAttr(tag, 'data') || extractAttr(tag, 'data-src');
    if (
      src &&
      (/pdf|viewer|blobtype=pdf|file=|application\/pdf/i.test(tag) || /\.pdf(?:$|[?#])/i.test(src))
    ) {
      addCandidate(src, true);
    }
  }

  // 5. Publisher-specific deterministic URL transforms from the resolved journal landing page
  try {
    const parsedLanding = new URL(landingUrl);
    const host = parsedLanding.hostname.toLowerCase();
    const pathNoSlash = parsedLanding.pathname.replace(/\/$/, '');

    if (host.includes('arxiv.org') && pathNoSlash.startsWith('/abs/')) {
      const id = pathNoSlash.slice(5);
      addCandidate(`https://arxiv.org/pdf/${id}.pdf`, true);
    }
    if (host.includes('mdpi.com') && !pathNoSlash.endsWith('/pdf')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}/pdf`, true);
    }
    if ((host.includes('biorxiv.org') || host.includes('medrxiv.org')) && pathNoSlash.includes('/content/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash.replace(/\.full$/, '')}.full.pdf`, true);
    }
    if (host.includes('journals.plos.org') && parsedLanding.searchParams.get('id')) {
      addCandidate(
        `${parsedLanding.origin}${parsedLanding.pathname.replace(/\/article$/, '/article/file')}?id=${encodeURIComponent(
          parsedLanding.searchParams.get('id')!
        )}&type=printable`,
        true
      );
    }
    if (host.includes('frontiersin.org') && pathNoSlash.endsWith('/full')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash.slice(0, -5)}/pdf`, true);
    }
    if (host.includes('nature.com') && pathNoSlash.startsWith('/articles/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}.pdf`, true);
    }
    if (host.includes('link.springer.com') && pathNoSlash.startsWith('/article/') && cleanDoi) {
      addCandidate(`${parsedLanding.origin}/content/pdf/${cleanDoi}.pdf`, true);
    }
    if ((host.includes('biomedcentral.com') || host.includes('springeropen.com')) && pathNoSlash.startsWith('/articles/') && cleanDoi) {
      addCandidate(`${parsedLanding.origin}/track/pdf/${cleanDoi}.pdf`, true);
    }
    if (host.includes('pmc.ncbi.nlm.nih.gov') || host.includes('ncbi.nlm.nih.gov/pmc')) {
      const pmcMatch = pathNoSlash.match(/(PMC\d+)/i);
      if (pmcMatch) {
        addCandidate(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcMatch[1].toUpperCase()}&blobtype=pdf`, true);
        addCandidate(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcMatch[1].toUpperCase()}/pdf/`, false);
      }
    }
    if (host.includes('peerj.com') && pathNoSlash.startsWith('/articles/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}.pdf`, true);
    }
    if (host.includes('cureus.com') && pathNoSlash.startsWith('/articles/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}.pdf`, true);
    }
    if (host.includes('onlinelibrary.wiley.com') && pathNoSlash.includes('/doi/') && cleanDoi) {
      addCandidate(`${parsedLanding.origin}/doi/pdfdirect/${cleanDoi}?download=true`, true);
    }
    if (host.includes('journals.sagepub.com') && pathNoSlash.includes('/doi/') && cleanDoi) {
      addCandidate(`${parsedLanding.origin}/doi/pdf/${cleanDoi}?download=true`, true);
    }
    if (host.includes('tandfonline.com') && pathNoSlash.includes('/doi/') && cleanDoi) {
      addCandidate(`${parsedLanding.origin}/doi/pdf/${cleanDoi}?needAccess=true`, true);
    }
    if (host.includes('bmj.com') && pathNoSlash.includes('/content/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash.replace(/\.full$/, '')}.full.pdf`, true);
    }
    if ((host.includes('jmir.org') || host.includes('jmirpublications.org')) && !pathNoSlash.endsWith('/pdf')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}/pdf`, true);
    }
    if (host.includes('sciencedirect.com') && pathNoSlash.includes('/science/article/')) {
      addCandidate(`${parsedLanding.origin}${pathNoSlash}/pdfft?isDTMRedir=true&download=true`, false);
    }
    if (host.includes('ieeexplore.ieee.org')) {
      const docMatch = pathNoSlash.match(/\/document\/(\d+)/);
      if (docMatch?.[1]) {
        addCandidate(`${parsedLanding.origin}/stampPDF/getPDF.jsp?tp=&arnumber=${docMatch[1]}&ref=`, true);
        addCandidate(`${parsedLanding.origin}/stamp/stamp.jsp?tp=&arnumber=${docMatch[1]}`, false);
      }
    }
    if (pathNoSlash.includes('/article/view/')) {
      // OJS galley viewer -> direct download transform
      addCandidate(`${parsedLanding.origin}${pathNoSlash.replace('/article/view/', '/article/download/')}`, false);
    }
    if (host.includes('scielo.')) {
      addCandidate(`${parsedLanding.origin}${parsedLanding.pathname}?format=pdf&lang=en`, false);
      addCandidate(`${parsedLanding.origin}${parsedLanding.pathname}?format=pdf`, false);
    }
  } catch {
    // ignore URL transform errors
  }

  // 6. JSON-LD / inline JS PDF URLs
  const jsonLdMatches =
    html.match(
      /"(?:contentUrl|encodingUrl|pdfUrl|pdf_url|pdfLink|downloadPdfUrl|articlePdfUrl|fullTextPdfUrl)"\s*:\s*"([^"]+)"/gi
    ) || [];
  for (const entry of jsonLdMatches) {
    const valMatch = entry.match(/:\s*"([^"]+)"/);
    if (valMatch?.[1]) {
      addCandidate(valMatch[1].replace(/\\\//g, '/'), true);
    }
  }

  // 7. Generic PDF URL attributes anywhere in HTML
  const attrRegex = /\b(?:href|data-pdf-url|data-download-url|src)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(html)) !== null) {
    const val = m[1];
    if (
      /\.pdf(?:$|[?#])/i.test(val) ||
      /\/pdf(?:\/|$|[?#])/i.test(val) ||
      /type=printable|downloadpdf|article-pdf|pdfplus|pdfdirect|epdf|blobtype=pdf|format=pdf|article\/download\//i.test(
        val
      )
    ) {
      if (!isJunkLinkTextOrUrl('', val)) {
        addCandidate(val, false);
      }
    }
  }

  return [...priorityCandidates, ...secondaryCandidates].slice(0, 25);
}

async function fetchJsonSafe(url: string): Promise<any | null> {
  try {
    const res = await safeFetchWithValidatedRedirects(url, {
      accept: 'application/json',
      maxBytes: MAX_HTML_BYTES,
      timeoutMs: 8000,
    });
    if (res.status >= 200 && res.status < 300) {
      return JSON.parse(res.buffer.toString('utf8'));
    }
  } catch {
    // ignore individual OA provider error
  }
  return null;
}

async function discoverDoiAndPmcFromMetadata(input: DoiPdfResolutionInput): Promise<{
  doi: string | null;
  extraPdfUrls: string[];
}> {
  const extraPdfUrls: string[] = [];

  // 1. Direct regex scan on doi, abstract, or title
  const inlineDoi = extractDoiFromTextBlob(input.doi, input.abstract, input.title);
  if (inlineDoi) {
    return { doi: inlineDoi, extraPdfUrls };
  }

  // 2. PMID lookup via NCBI PMC ID Converter + EuropePMC
  const cleanPmid = String(input.pmid || '').replace(/[^0-9]/g, '').trim();
  if (cleanPmid) {
    const [idConv, epmc] = await Promise.all([
      fetchJsonSafe(
        `https://www.ncbi.nlm.nih.gov/pmc/utils/idconv/v1.0/?tool=sysevidence&email=research@sysevidence.org&ids=${cleanPmid}&format=json`
      ),
      fetchJsonSafe(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:${cleanPmid}%20AND%20SRC:MED&format=json`
      ),
    ]);

    const rec = Array.isArray(idConv?.records) ? idConv.records[0] : null;
    if (rec?.pmcid) {
      const pmcid = String(rec.pmcid).trim().toUpperCase();
      extraPdfUrls.push(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`);
      extraPdfUrls.push(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`);
    }
    const foundFromIdConv = normalizeDoi(rec?.doi);
    if (foundFromIdConv) {
      return { doi: foundFromIdConv, extraPdfUrls };
    }

    const epmcRec = Array.isArray(epmc?.resultList?.result) ? epmc.resultList.result[0] : null;
    if (epmcRec?.pmcid) {
      const pmcid = String(epmcRec.pmcid).trim().toUpperCase();
      extraPdfUrls.push(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`);
      extraPdfUrls.push(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`);
    }
    const foundFromEpmc = normalizeDoi(epmcRec?.doi);
    if (foundFromEpmc) {
      return { doi: foundFromEpmc, extraPdfUrls };
    }
  }

  // 3. Title + year lookup via Crossref & OpenAlex when DOI is missing
  const title = (input.title || '').trim();
  if (title.length >= 12) {
    const encodedTitle = encodeURIComponent(title);
    const [crossrefSearch, openAlexSearch] = await Promise.all([
      fetchJsonSafe(`https://api.crossref.org/works?query.bibliographic=${encodedTitle}&rows=3`),
      fetchJsonSafe(`https://api.openalex.org/works?search=${encodedTitle}&per-page=3`),
    ]);

    const crItems = crossrefSearch?.message?.items;
    if (Array.isArray(crItems)) {
      for (const item of crItems) {
        const candidateTitle = Array.isArray(item?.title) ? item.title[0] : item?.title;
        if (isStrongTitleMatch(candidateTitle, title)) {
          const matchedDoi = normalizeDoi(item?.DOI);
          if (matchedDoi) return { doi: matchedDoi, extraPdfUrls };
        }
      }
    }

    const oaItems = openAlexSearch?.results;
    if (Array.isArray(oaItems)) {
      for (const item of oaItems) {
        if (isStrongTitleMatch(item?.title, title)) {
          if (item?.best_oa_location?.pdf_url) extraPdfUrls.push(item.best_oa_location.pdf_url);
          const matchedDoi = normalizeDoi(item?.doi);
          if (matchedDoi) return { doi: matchedDoi, extraPdfUrls };
        }
      }
    }
  }

  return { doi: null, extraPdfUrls };
}

async function fetchPmcOaServicePdfUrls(pmcid: string): Promise<string[]> {
  const cleanPmcid = pmcid.trim().toUpperCase();
  if (!/^PMC\d+$/i.test(cleanPmcid)) return [];
  try {
    const res = await safeFetchWithValidatedRedirects(
      `https://www.ncbi.nlm.nih.gov/pmc/utils/oa/oa.fcgi?id=${encodeURIComponent(cleanPmcid)}`,
      {
        accept: 'application/xml,text/xml,*/*;q=0.8',
        maxBytes: MAX_HTML_BYTES,
        timeoutMs: 7000,
      }
    );
    if (res.status < 200 || res.status >= 300) return [];
    const xml = res.buffer.toString('utf8');
    const urls: string[] = [];
    const linkMatches = xml.match(/<link\b[^>]*>/gi) || [];
    for (const tag of linkMatches) {
      if (/format\s*=\s*["']pdf["']/i.test(tag)) {
        const href = extractAttr(tag, 'href');
        if (href) {
          const httpsUrl = href.replace(/^ftp:\/\/ftp\.ncbi\.nlm\.nih\.gov\//i, 'https://ftp.ncbi.nlm.nih.gov/');
          if (httpsUrl.startsWith('http://') || httpsUrl.startsWith('https://')) {
            urls.push(httpsUrl);
          }
        }
      }
    }
    return urls;
  } catch {
    return [];
  }
}

async function discoverOpenAccessApiPdfUrls(
  cleanDoi: string,
  currentLandingUrl?: string
): Promise<{ pdfUrls: string[]; oaLandingUrls: string[]; pmcids: string[]; discoveredLandingUrl?: string }> {
  const encodedDoi = encodeURIComponent(cleanDoi);
  const pdfUrls: string[] = [];
  const oaLandingUrls: string[] = [];
  const pmcids = new Set<string>();
  const seen = new Set<string>();
  const seenLanding = new Set<string>();
  let discoveredLandingUrl = currentLandingUrl;

  const pushPdfUrl = (url?: string | null) => {
    if (!url || typeof url !== 'string') return;
    const clean = url.trim();
    if ((clean.startsWith('http://') || clean.startsWith('https://')) && !seen.has(clean)) {
      seen.add(clean);
      pdfUrls.push(clean);
    }
  };

  const pushLandingUrl = (url?: string | null) => {
    if (!url || typeof url !== 'string') return;
    const clean = url.trim();
    if (
      (clean.startsWith('http://') || clean.startsWith('https://')) &&
      !seenLanding.has(clean) &&
      clean !== currentLandingUrl
    ) {
      seenLanding.add(clean);
      oaLandingUrls.push(clean);
    }
  };

  const [unpaywall, openAlex, crossref, europePmc, semanticScholar, ncbiIdConv] = await Promise.all([
    fetchJsonSafe(`https://api.unpaywall.org/v2/${encodedDoi}?email=research@sysevidence.org`),
    fetchJsonSafe(`https://api.openalex.org/works/https://doi.org/${encodedDoi}`),
    fetchJsonSafe(`https://api.crossref.org/works/${encodedDoi}`),
    fetchJsonSafe(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:"${encodedDoi}"&resultType=core&format=json`
    ),
    fetchJsonSafe(
      `https://api.semanticscholar.org/graph/v1/paper/DOI:${encodedDoi}?fields=openAccessPdf,externalIds`
    ),
    fetchJsonSafe(
      `https://www.ncbi.nlm.nih.gov/pmc/utils/idconv/v1.0/?tool=sysevidence&email=research@sysevidence.org&ids=${encodedDoi}&format=json`
    ),
  ]);

  if (unpaywall) {
    if (!discoveredLandingUrl && unpaywall.best_oa_location?.url_for_landing_page) {
      discoveredLandingUrl = unpaywall.best_oa_location.url_for_landing_page;
    }
    pushPdfUrl(unpaywall.best_oa_location?.url_for_pdf);
    pushLandingUrl(unpaywall.best_oa_location?.url_for_landing_page);
    pushLandingUrl(unpaywall.best_oa_location?.url);
    if (Array.isArray(unpaywall.oa_locations)) {
      for (const loc of unpaywall.oa_locations) {
        pushPdfUrl(loc?.url_for_pdf);
        pushLandingUrl(loc?.url_for_landing_page);
        pushLandingUrl(loc?.url);
      }
    }
  }

  if (openAlex) {
    if (!discoveredLandingUrl && openAlex.primary_location?.landing_page_url) {
      discoveredLandingUrl = openAlex.primary_location.landing_page_url;
    }
    pushPdfUrl(openAlex.best_oa_location?.pdf_url);
    pushPdfUrl(openAlex.primary_location?.pdf_url);
    pushLandingUrl(openAlex.best_oa_location?.landing_page_url);
    pushLandingUrl(openAlex.primary_location?.landing_page_url);
    if (Array.isArray(openAlex.locations)) {
      for (const loc of openAlex.locations) {
        pushPdfUrl(loc?.pdf_url);
        if (loc?.is_oa) {
          pushLandingUrl(loc?.landing_page_url);
        }
      }
    }
    if (openAlex.open_access?.oa_url) {
      pushPdfUrl(openAlex.open_access.oa_url);
      pushLandingUrl(openAlex.open_access.oa_url);
    }
  }

  if (crossref?.message) {
    if (!discoveredLandingUrl && crossref.message.URL) {
      discoveredLandingUrl = crossref.message.URL;
    }
    if (Array.isArray(crossref.message.link)) {
      for (const link of crossref.message.link) {
        if (
          link?.URL &&
          (String(link['content-type'] || '').toLowerCase().includes('pdf') ||
            /\.pdf(?:$|[?#])/i.test(link.URL))
        ) {
          pushPdfUrl(link.URL);
        }
      }
    }
  }

  const epmcResults = europePmc?.resultList?.result;
  if (Array.isArray(epmcResults) && epmcResults.length > 0) {
    for (const rec of epmcResults) {
      if (rec?.pmcid) {
        const pmcid = String(rec.pmcid).trim().toUpperCase();
        pmcids.add(pmcid);
        pushPdfUrl(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`);
        pushPdfUrl(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`);
      }
      const ftList = rec?.fullTextUrlList?.fullTextUrl;
      if (Array.isArray(ftList)) {
        for (const ft of ftList) {
          if (ft?.url && String(ft?.documentStyle || '').toLowerCase() === 'pdf') {
            pushPdfUrl(ft.url);
          } else if (ft?.url && String(ft?.availabilityCode || '').toUpperCase() === 'OA') {
            pushLandingUrl(ft.url);
          }
        }
      }
    }
  }

  if (semanticScholar?.openAccessPdf?.url) {
    pushPdfUrl(semanticScholar.openAccessPdf.url);
  }
  const s2PmcId = semanticScholar?.externalIds?.PubMedCentral;
  if (s2PmcId) {
    const pmcid = String(s2PmcId).toUpperCase().startsWith('PMC')
      ? String(s2PmcId).toUpperCase()
      : `PMC${s2PmcId}`;
    pmcids.add(pmcid);
    pushPdfUrl(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`);
    pushPdfUrl(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`);
  }

  const ncbiRecords = ncbiIdConv?.records;
  if (Array.isArray(ncbiRecords)) {
    for (const rec of ncbiRecords) {
      if (rec?.pmcid) {
        const pmcid = String(rec.pmcid).trim().toUpperCase();
        pmcids.add(pmcid);
        pushPdfUrl(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`);
        pushPdfUrl(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`);
      }
    }
  }

  if (pmcids.size > 0) {
    const oaXmlResults = await Promise.all([...pmcids].slice(0, 2).map((id) => fetchPmcOaServicePdfUrls(id)));
    for (const urls of oaXmlResults) {
      urls.forEach(pushPdfUrl);
    }
  }

  return { pdfUrls, oaLandingUrls, pmcids: [...pmcids], discoveredLandingUrl };
}

function buildPdfFilename(
  contentDisposition: string,
  cleanDoi: string,
  title?: string
): string {
  const dispMatch =
    contentDisposition.match(/filename\*=UTF-8''([^;\n]+)/i) ||
    contentDisposition.match(/filename="?([^";\n]+)"?/i);
  if (dispMatch && dispMatch[1]) {
    const cleanName = decodeURIComponent(dispMatch[1]).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (cleanName.toLowerCase().endsWith('.pdf')) return cleanName;
  }

  const base = (title || cleanDoi)
    .slice(0, 42)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'Journal_Article'}.pdf`;
}

async function tryDownloadRealPdf(
  candidateUrl: string,
  referer: string | undefined,
  cookies: string | undefined,
  cleanDoi: string,
  depth = 0,
  visited = new Set<string>()
): Promise<{ buffer: Buffer; finalUrl: string; contentDisposition: string } | null> {
  if (visited.has(candidateUrl) || depth > 2) return null;
  visited.add(candidateUrl);

  try {
    const res = await fetchWithHtmlRedirectResolution(candidateUrl, {
      accept: 'application/pdf,application/octet-stream,text/html,*/*;q=0.8',
      referer,
      cookies,
      maxBytes: MAX_PDF_BYTES,
      timeoutMs: STEP_TIMEOUT_MS,
    });

    if (res.status >= 200 && res.status < 300 && isPdfBuffer(res.buffer)) {
      return {
        buffer: res.buffer,
        finalUrl: res.finalUrl,
        contentDisposition: res.contentDisposition,
      };
    }

    // If the PDF button opened an intermediate viewer / galley / frame webpage, scan inside it for the actual PDF!
    const looksHtml =
      res.contentType.includes('text/html') ||
      res.contentType.includes('xhtml') ||
      (res.buffer.length < MAX_HTML_BYTES &&
        /<(?:html|meta|head|body|iframe|embed)/i.test(res.buffer.subarray(0, 1024).toString('utf8')));

    if (res.status >= 200 && res.status < 300 && looksHtml && res.buffer.length < MAX_HTML_BYTES && depth < 2) {
      const subHtml = res.buffer.toString('utf8');
      const subCandidates = extractPdfCandidatesFromHtml(subHtml, res.finalUrl, cleanDoi).slice(0, 6);
      for (const subUrl of subCandidates) {
        if (visited.has(subUrl)) continue;
        const found = await tryDownloadRealPdf(
          subUrl,
          res.finalUrl,
          res.cookies || cookies,
          cleanDoi,
          depth + 1,
          visited
        );
        if (found) return found;
      }
    }
  } catch {
    // continue to next candidate
  }
  return null;
}

export async function resolveAndDownloadDoiPdf(
  input: DoiPdfResolutionInput
): Promise<DoiPdfResolutionResult> {
  const rawDoi = (input.doi || '').trim();
  const explicitPageUrl = (input.pageUrl || '').trim();
  let cleanDoi = normalizeDoi(rawDoi);
  const preDiscoveredPmcUrls: string[] = [];

  // STEP 0: If the user explicitly supplied an opened Web Page URL or PDF link, check it first!
  if (explicitPageUrl && /^https?:\/\//i.test(explicitPageUrl)) {
    try {
      const pageRes = await fetchWithHtmlRedirectResolution(explicitPageUrl, {
        accept: 'application/pdf,text/html,application/xhtml+xml,*/*;q=0.8',
        maxBytes: MAX_PDF_BYTES,
        timeoutMs: STEP_TIMEOUT_MS,
      });

      if (pageRes.status >= 200 && pageRes.status < 300 && isPdfBuffer(pageRes.buffer)) {
        return await buildSuccessResponse(
          pageRes.buffer,
          cleanDoi || 'WEBPAGE',
          explicitPageUrl,
          pageRes.finalUrl,
          pageRes.contentDisposition,
          input.title
        );
      }

      if (pageRes.status >= 200 && pageRes.status < 300 && pageRes.buffer.length < MAX_HTML_BYTES) {
        const html = pageRes.buffer.toString('utf8');
        if (!cleanDoi) {
          cleanDoi = extractDoiFromTextBlob(html) || null;
        }
        const pageCandidates = extractPdfCandidatesFromHtml(html, pageRes.finalUrl, cleanDoi || 'webpage');
        for (const candidate of pageCandidates) {
          const downloaded = await tryDownloadRealPdf(
            candidate,
            pageRes.finalUrl,
            pageRes.cookies,
            cleanDoi || 'webpage'
          );
          if (downloaded) {
            return await buildSuccessResponse(
              downloaded.buffer,
              cleanDoi || 'WEBPAGE',
              pageRes.finalUrl,
              downloaded.finalUrl,
              downloaded.contentDisposition,
              input.title
            );
          }
        }
      }
    } catch {
      // Fall through to standard DOI / OA pipeline if available, or report clearly below
    }
  }

  if (!cleanDoi) {
    const discovered = await discoverDoiAndPmcFromMetadata(input);
    cleanDoi = discovered.doi;
    preDiscoveredPmcUrls.push(...discovered.extraPdfUrls);
  }

  if (!cleanDoi && preDiscoveredPmcUrls.length === 0) {
    return {
      success: false,
      source: 'unavailable',
      reasonCode: explicitPageUrl ? 'PAYWALLED_OR_BLOCKED' : rawDoi ? 'INVALID_DOI' : 'NO_DOI',
      landingUrl: explicitPageUrl || undefined,
      message: explicitPageUrl
        ? 'Could not download the PDF from that webpage link (it may require browser sign-in or Cloudflare verification). Open the PDF in your browser, save it, and click Upload PDF.'
        : rawDoi
        ? `Invalid DOI format ("${rawDoi}") and no DOI could be matched via Crossref/OpenAlex/PMID.`
        : 'No DOI attached and none could be matched by PMID/title. Add a DOI or upload the PDF manually.',
    };
  }

  const canonicalDoiUrl = cleanDoi ? `https://doi.org/${encodeURI(cleanDoi)}` : '';
  let landingUrl: string | undefined = explicitPageUrl || undefined;
  let landingCookies = '';
  const candidatePdfUrls: string[] = [];
  const seenCandidates = new Set<string>();

  const queueCandidate = (u?: string) => {
    if (u && !seenCandidates.has(u)) {
      seenCandidates.add(u);
      candidatePdfUrls.push(u);
    }
  };

  preDiscoveredPmcUrls.forEach(queueCandidate);

  // STEP 1: Resolve https://doi.org/<doi> directly to the journal article webpage (following meta/JS redirects)
  if (canonicalDoiUrl && cleanDoi) {
    try {
      const landingRes = await fetchWithHtmlRedirectResolution(canonicalDoiUrl, {
        accept: 'application/pdf,text/html,application/xhtml+xml,*/*;q=0.8',
        maxBytes: MAX_PDF_BYTES,
        timeoutMs: STEP_TIMEOUT_MS,
      });

      landingUrl = landingRes.finalUrl;
      landingCookies = landingRes.cookies;

      // Some DOIs resolve directly to a PDF binary
      if (landingRes.status >= 200 && landingRes.status < 300 && isPdfBuffer(landingRes.buffer)) {
        return await buildSuccessResponse(
          landingRes.buffer,
          cleanDoi,
          landingUrl,
          landingRes.finalUrl,
          landingRes.contentDisposition,
          input.title
        );
      }

      // Parse journal webpage HTML for PDF buttons, citation_pdf_url, iframes & download links
      if (landingRes.contentType.includes('text/html') || landingRes.buffer.length < MAX_HTML_BYTES) {
        const html = landingRes.buffer.toString('utf8');
        const extracted = extractPdfCandidatesFromHtml(html, landingUrl, cleanDoi);
        extracted.forEach(queueCandidate);
      }
    } catch {
      // Direct doi.org landing may fail or time out; continue to OA APIs using the verified DOI
    }
  }

  // Try candidates discovered directly from the journal webpage / pre-discovered PMC first
  for (const candidate of candidatePdfUrls) {
    const downloaded = await tryDownloadRealPdf(candidate, landingUrl, landingCookies, cleanDoi || 'pmid_article');
    if (downloaded) {
      return await buildSuccessResponse(
        downloaded.buffer,
        cleanDoi || 'PMC',
        landingUrl || canonicalDoiUrl || downloaded.finalUrl,
        downloaded.finalUrl,
        downloaded.contentDisposition,
        input.title
      );
    }
  }

  // STEP 2: Discover Open Access PDF URLs & OA landing webpages via Unpaywall, OpenAlex, Crossref, Europe PMC, Semantic Scholar & NCBI OA
  if (cleanDoi) {
    const oaDiscovery = await discoverOpenAccessApiPdfUrls(cleanDoi, landingUrl);
    if (!landingUrl && oaDiscovery.discoveredLandingUrl) {
      landingUrl = oaDiscovery.discoveredLandingUrl;
    }

    const oaCandidates = oaDiscovery.pdfUrls.filter((u) => !seenCandidates.has(u));
    for (const oaUrl of oaCandidates) {
      seenCandidates.add(oaUrl);
      const downloaded = await tryDownloadRealPdf(oaUrl, landingUrl, landingCookies, cleanDoi);
      if (downloaded) {
        return await buildSuccessResponse(
          downloaded.buffer,
          cleanDoi,
          landingUrl || canonicalDoiUrl,
          downloaded.finalUrl,
          downloaded.contentDisposition,
          input.title
        );
      }
    }

    // STEP 3: Open OA repository / PubMed landing webpages and scan inside each page for its "PDF" option
    const secondaryPages = [...oaDiscovery.oaLandingUrls];
    const cleanPmid = String(input.pmid || '').replace(/[^0-9]/g, '').trim();
    if (cleanPmid) {
      secondaryPages.push(`https://pubmed.ncbi.nlm.nih.gov/${cleanPmid}/`);
    }

    for (const page of secondaryPages.slice(0, 5)) {
      try {
        const pageRes = await fetchWithHtmlRedirectResolution(page, {
          accept: 'application/pdf,text/html,application/xhtml+xml,*/*;q=0.8',
          maxBytes: MAX_PDF_BYTES,
          timeoutMs: STEP_TIMEOUT_MS,
        });
        if (pageRes.status >= 200 && pageRes.status < 300 && isPdfBuffer(pageRes.buffer)) {
          return await buildSuccessResponse(
            pageRes.buffer,
            cleanDoi,
            pageRes.finalUrl,
            pageRes.finalUrl,
            pageRes.contentDisposition,
            input.title
          );
        }
        if (pageRes.status >= 200 && pageRes.status < 300 && pageRes.buffer.length < MAX_HTML_BYTES) {
          const html = pageRes.buffer.toString('utf8');
          const extracted = extractPdfCandidatesFromHtml(html, pageRes.finalUrl, cleanDoi);
          for (const c of extracted) {
            if (seenCandidates.has(c)) continue;
            seenCandidates.add(c);
            const downloaded = await tryDownloadRealPdf(c, pageRes.finalUrl, pageRes.cookies, cleanDoi);
            if (downloaded) {
              return await buildSuccessResponse(
                downloaded.buffer,
                cleanDoi,
                pageRes.finalUrl,
                downloaded.finalUrl,
                downloaded.contentDisposition,
                input.title
              );
            }
          }
        }
      } catch {
        // continue to next OA landing page
      }
    }
  }

  const hostLabel = (() => {
    try {
      return landingUrl ? new URL(landingUrl).hostname : 'journal website';
    } catch {
      return 'journal website';
    }
  })();

  return {
    success: false,
    source: 'unavailable',
    reasonCode: 'PAYWALLED_OR_BLOCKED',
    doi: cleanDoi || undefined,
    landingUrl: landingUrl || canonicalDoiUrl,
    message: `DOI verified (${cleanDoi || 'PMC/PMID'}), but automated PDF download from ${hostLabel} was blocked or paywalled. Open the webpage, click PDF, and paste the PDF link or upload the downloaded PDF.`,
  };
}

function isReadableParsedPdfText(str: string): boolean {
  if (!str || str.trim().length < 25) return false;
  const lower = str.toLowerCase();
  if (
    lower.includes('endobj') ||
    lower.includes('startxref') ||
    lower.includes('endstream') ||
    lower.includes('%pdf-') ||
    /\b\d+\s+\d+\s+obj\b/i.test(str)
  ) {
    return false;
  }
  const alphaCount = (str.slice(0, 3000).match(/[a-zA-Z]/g) || []).length;
  return alphaCount >= 20;
}

async function buildSuccessResponse(
  pdfBuffer: Buffer,
  cleanDoi: string,
  landingUrl: string,
  pdfSourceUrl: string,
  contentDisposition: string,
  title?: string
): Promise<DoiPdfResolutionResult> {
  let extractedText = '';
  let numPages = 1;

  try {
    const parsed = await pdfParse(pdfBuffer);
    if (parsed) {
      numPages = parsed.numpages || 1;
      if (parsed.text && isReadableParsedPdfText(parsed.text)) {
        extractedText = parsed.text.trim();
      }
    }
  } catch {
    // Image/scanned PDF or unsupported font stream; still keep genuine PDF binary!
  }

  if (!extractedText) {
    extractedText = `DOWNLOADED JOURNAL PDF (${numPages} pages)\nDOI: https://doi.org/${cleanDoi}\nSource URL: ${pdfSourceUrl}\n\nNote: This PDF uses embedded or scanned page streams; view the full original manuscript in the Visual PDF Reader tab.`;
  }

  const fileName = buildPdfFilename(contentDisposition, cleanDoi, title);

  return {
    success: true,
    source: 'journal_pdf',
    message: `Downloaded full-text PDF (${numPages} pages) from journal website via DOI ${cleanDoi}.`,
    doi: cleanDoi !== 'PMC' ? cleanDoi : undefined,
    landingUrl,
    pdfSourceUrl,
    fileName,
    numPages,
    fullTextContent: extractedText,
    pdfBase64: pdfBuffer.toString('base64'),
    byteLength: pdfBuffer.length,
  };
}
