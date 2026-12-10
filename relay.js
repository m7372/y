// وسيط بث لقسم AlameeereFullLive: يمرر سيرفرات http (إكستريم) عبر https حتى تشتغل على GitHub Pages.
// المضيفات المسموحة فقط من RELAY_HOSTS، والروابط الداخلية في قوائم m3u8 تكون موقّعة.
const express = require('express');
const crypto = require('crypto');
const { Readable } = require('stream');
const { SECRET_KEY } = require('./shared-config');
const app = express();
const HOSTS = (process.env.RELAY_HOSTS || 'foxbleu.org').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const sign = u => crypto.createHmac('sha256', SECRET_KEY).update(u).digest('hex').slice(0, 24);
const allowed = u => { try { const h = new URL(u).hostname.toLowerCase(); return HOSTS.some(x => h === x || h.endsWith('.' + x)); } catch { return false; } };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

app.get('/', async (req, res) => {
  const u = String(req.query.url || '');
  if (!/^https?:\/\//i.test(u)) return res.status(400).json({ error: 'url required' });
  if (!allowed(u) && req.query.s !== sign(u)) return res.status(403).json({ error: 'host not allowed' });
  const ctrl = new AbortController(); req.on('close', () => ctrl.abort());
  try {
    const headers = { 'User-Agent': UA };
    if (req.headers.range) headers.Range = req.headers.range;
    const r = await fetch(u, { headers, redirect: 'follow', signal: ctrl.signal });
    const finalUrl = r.url || u;
    const ct = r.headers.get('content-type') || '';
    const self = `${req.protocol}://${req.get('host')}${req.baseUrl}/`;
    const wrap = abs => `${self}?url=${encodeURIComponent(abs)}&s=${sign(abs)}`;
    if (/mpegurl/i.test(ct) || /\.m3u8(\?|$)/i.test(finalUrl)) {
      const txt = await r.text();
      const out = txt.split(/\r?\n/).map(line => {
        const t = line.trim();
        if (!t) return line;
        if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (m, p) => `URI="${wrap(new URL(p, finalUrl).href)}"`);
        return wrap(new URL(t, finalUrl).href);
      }).join('\n');
      res.set({ 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-cache' });
      return res.status(r.status).send(out);
    }
    res.status(r.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) { const v = r.headers.get(h); if (v) res.set(h, v); }
    if (!r.body) return res.end();
    Readable.fromWeb(r.body).on('error', () => res.end()).pipe(res);
  } catch (e) {
    if (!res.headersSent) res.status(502).json({ error: 'relay failed', detail: e.message });
  }
});
module.exports = app;
