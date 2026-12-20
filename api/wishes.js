// قسم الآراء: GET يرجع الرسائل المنشورة، POST يستقبل رسالة جديدة (تنتظر الموافقة)
const { redis, ipOf, readAll, KEY } = require('./_redis');
const TYPES = ['تهنئة', 'رأي'];
// تنبيه على التلفون عن طريق تطبيق ntfy (اسم القناة في متغير NTFY_TOPIC في Vercel)
async function notify(w) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return;
  try {
    await fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic, title: (w.type === 'رأي' ? 'رأي جديد' : 'تهنئة جديدة') + ' من ' + w.name,
        message: (w.rider ? 'إلى ' + w.rider + ': ' : '') + w.msg,
        click: 'https://www.jumpbahrain.com/admin', tags: ['speech_balloon']
      })
    });
  } catch (e) {}
}
const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (req.method === 'GET') {
      const all = readAll(await redis(['HGETALL', KEY]));
      const pub = all.filter(w => w.ok).slice(0, 30)
        .map(w => ({ name: w.name, type: w.type, rider: w.rider, msg: w.msg, ts: w.ts }));
      res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=60');
      return res.status(200).json({ items: pub });
    }
    if (req.method === 'POST') {
      let b = req.body || {};
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      if (b.website) return res.status(200).json({ ok: true }); // فخ للسبام
      const w = {
        name: clean(b.name, 60), type: TYPES.includes(b.type) ? b.type : 'تهنئة',
        rider: clean(b.rider, 60), msg: clean(b.msg, 300)
      };
      if (!w.name || !w.msg) return res.status(400).json({ error: 'missing' });
      const ip = ipOf(req);
      const slow = await redis(['SET', 'rl:' + ip, '1', 'EX', '30', 'NX']);
      if (slow === null) return res.status(429).json({ error: 'wait' });
      const day = await redis(['INCR', 'rd:' + ip]);
      if (day === 1) await redis(['EXPIRE', 'rd:' + ip, '86400']);
      if (day > 10) return res.status(429).json({ error: 'limit' });
      if ((await redis(['HLEN', KEY])) > 3000) return res.status(503).json({ error: 'full' });
      w.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      w.ts = Date.now(); w.ok = false;
      await redis(['HSET', KEY, w.id, JSON.stringify(w)]);
      await notify(w);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
