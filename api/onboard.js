// Called by signup.html when a signup finishes.
// Exchanges Meta's one-time code for the client's token, then turns on messages for their WhatsApp account.
// Needs one Vercel variable: FB_APP_SECRET (App Dashboard > App settings > Basic > App secret).
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { code, waba } = req.body || {};
  if (!code || !/^\d{6,25}$/.test(String(waba))) return res.status(400).json({ error: 'missing code or WhatsApp account ID' });
  const secret = process.env.FB_APP_SECRET;
  if (!secret) return res.status(500).json({ error: 'FB_APP_SECRET is not set in Vercel' });
  const tok = await (await fetch('https://graph.facebook.com/v21.0/oauth/access_token?client_id=1139938071774256'
    + '&client_secret=' + encodeURIComponent(secret) + '&code=' + encodeURIComponent(code))).json();
  if (!tok.access_token) return res.status(400).json({ step: 'token', ...tok });
  const sub = await (await fetch('https://graph.facebook.com/v21.0/' + waba + '/subscribed_apps',
    { method: 'POST', headers: { Authorization: 'Bearer ' + tok.access_token } })).json();
  return res.status(sub.success ? 200 : 400).json({ step: 'subscribe', ...sub });
}
