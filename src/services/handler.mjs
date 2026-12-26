import { createHash, createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { cards, validComparison, validPublication } from '../../web/services.mjs';

const token = () => randomBytes(24).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const isToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/u.test(value);
const escape = (value) => String(value).replace(/[&<>"']/gu, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};

export function createHandler({ store, config, pageTemplate, now = () => new Date() }) {
  return async function handle(req) {
    const url = new URL(req.url);
    const action = url.searchParams.get('action');
    const origin = req.headers.get('origin');
    const allowedOrigin = origin === config.origin || (config.loopback
      && /^http:\/\/(?:127\.0\.0\.1|localhost):\d{1,5}$/u.test(origin ?? ''));
    const cors = allowedOrigin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Annual-Removal-Key',
    } : {};
    const respond = (body, status = 200, extra = {}) => new Response(body, {
      status, headers: { ...headers, Vary: 'Origin', ...cors, ...extra },
    });
    const json = (body, status = 200) => respond(JSON.stringify(body), status, {
      'Content-Type': 'application/json; charset=utf-8',
    });

    try {
      if (!store) return json({ error: 'Service unavailable.' }, 503);
      if (req.method === 'OPTIONS') return respond(null, allowedOrigin ? 204 : 403);
      if (req.method === 'GET' && action === 'page') {
        const id = url.searchParams.get('id');
        const page = isToken(id) ? await store.publication(id) : null;
        if (!page) return json({ error: 'Page unavailable.' }, 404);
        const fields = [
          ['{{NAME}}', escape(page.name)],
          ['{{HANDLE}}', page.handle ? '<p>@' + escape(page.handle) + '</p>' : ''],
          ['{{YEAR}}', escape(page.year)],
          ['{{CARDS}}', Object.entries(page.cards).map(([key, value]) =>
            '<dt>' + escape(cards[key]) + '</dt><dd>' + escape(value) + '</dd>').join('')],
        ];
        const replacements = new Map(fields);
        return respond(pageTemplate.replace(/\{\{(?:NAME|HANDLE|YEAR|CARDS)\}\}/gu,
          (key) => replacements.get(key)), 200, { 'Content-Type': 'text/html; charset=utf-8' });
      }
      if (req.method === 'GET' && action === 'remove') {
        const nonce = token();
        return respond(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Remove your Annual data</title>
<h1>Remove your Annual data</h1><p>This removes the contribution or public page linked to this key.</p>
<button id="remove" type="button">Remove data</button><p id="status" role="status"></p>
<script nonce="${nonce}">
const button = document.getElementById('remove');
const status = document.getElementById('status');
const key = location.hash.slice(1);
button.disabled = !/^[A-Za-z0-9_-]{32}$/.test(key);
button.onclick = async () => {
  button.disabled = true;
  try {
    const result = await fetch('?action=delete', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({token:key})});
    if (!result.ok) throw Error();
    history.replaceState(null, '', location.pathname + location.search);
    status.textContent = 'Removal complete.';
  } catch {
    status.textContent = 'Removal failed. Try again.';
    button.disabled = false;
  }
};
</script></html>`, 200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': headers['Content-Security-Policy'] + "; script-src 'nonce-" + nonce + "'; connect-src 'self'",
        });
      }
      if (req.method !== 'POST') return json({ error: 'Method unavailable.' }, 405);
      if (!allowedOrigin) return json({ error: 'Origin unavailable.' }, 403);
      if (!/^application\/json(?:;|$)/iu.test(req.headers.get('content-type') ?? '')) {
        return json({ error: 'Expected JSON.' }, 415);
      }

      const reader = req.body?.getReader();
      if (!reader) return json({ error: 'Expected a body.' }, 400);
      const decoder = new TextDecoder();
      let size = 0;
      let text = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) {
          await reader.cancel();
          return json({ error: 'Request is too large.' }, 413);
        }
        text += decoder.decode(value, { stream: true });
      }
      let payload;
      try {
        payload = JSON.parse(text + decoder.decode());
      } catch {
        return json({ error: 'Invalid JSON.' }, 400);
      }
      if (action === 'delete') {
        if (!payload || Object.keys(payload).length !== 1 || !isToken(payload.token)) {
          return json({ error: 'Invalid removal key.' }, 400);
        }
        await store.remove(digest(payload.token));
        return respond(null, 204);
      }

      const compare = action === 'compare' && config.compare;
      const publish = action === 'publish' && config.publish;
      if (!compare && !publish) return json({ error: 'Service unavailable.' }, 503);
      if (!(compare ? validComparison(payload) : validPublication(payload))) {
        return json({ error: 'Invalid submission fields.' }, 400);
      }
      // Vercel sets this header at its proxy boundary. Never use client IDs.
      const ip = req.headers.get('x-vercel-forwarded-for');
      if (!isIP(ip ?? '')) return json({ error: 'Service unavailable.' }, 503);
      const day = now().toISOString().slice(0, 10);
      const rate = createHmac('sha256', config.rateSecret).update(`${action}|${day}|${ip}`).digest('hex');
      const id = token();
      const removal = req.headers.get('annual-removal-key');
      if (!isToken(removal)) return json({ error: 'Invalid removal key.' }, 400);
      const saved = await store.add({ action, payload, id, digest: digest(removal), rate, day });
      if (!saved) return json({ error: 'Daily submission limit reached.' }, 429);

      const deleteUrl = new URL('/api/annual?action=remove#' + removal, config.origin).href;
      if (publish) {
        const pageUrl = new URL('/api/annual?action=page&id=' + id, config.origin).href;
        return json({ pageUrl, deleteUrl }, 201);
      }
      // A contribution remains removable even if the aggregate query fails.
      let comparison = null;
      try {
        comparison = await store.comparison(payload);
      } catch {
        // Do not log request or database details.
      }
      return json({ comparison, deleteUrl }, 201);
    } catch {
      return json({ error: 'Service unavailable.' }, 503);
    }
  };
}
