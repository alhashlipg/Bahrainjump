// صفحة الإدارة: تحتاج كلمة السر ADMIN_PASSWORD من إعدادات Vercel
const crypto = require('crypto');
const { redis, ipOf, readAll, KEY } = require('./_redis');

function same(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  try {
    const pass = process.env.ADMIN_PASSWORD;
    if (!pass) return res.status(500).json({ error: 'no-password' });
    const ip = ipOf(req);
    const fails = Number(await redis(['GET', 'af:' + ip])) || 0;
    if (fails >= 8) return res.status(429).json({ error: 'locked' });
    if (!same(req.headers['x-admin-pass'] || '', pass)) {
      await redis(['INCR', 'af:' + ip]); await redis(['EXPIRE', 'af:' + ip, '900']);
      return res.status(401).json({ error: 'wrong' });
    }
    if (req.method === 'GET') {
      return res.status(200).json({ items: readAll(await redis(['HGETALL', KEY])) });
    }
    if (req.method === 'POST') {
      let b = req.body || {};
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      const id = String(b.id || '');
      const raw = await redis(['HGET', KEY, id]);
      if (!raw) return res.status(404).json({ error: 'not-found' });
      if (b.action === 'delete') { await redis(['HDEL', KEY, id]); return res.status(200).json({ ok: true }); }
      const w = JSON.parse(raw);
      if (b.action === 'approve') w.ok = true;
      else if (b.action === 'hide') w.ok = false;
      else return res.status(400).json({ error: 'action' });
      await redis(['HSET', KEY, id, JSON.stringify(w)]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
