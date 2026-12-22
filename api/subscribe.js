// Connects a new practice's WhatsApp account to the bot's webhook.
// Open: https://md-whatsapp-assistant.vercel.app/api/subscribe?waba=<WhatsApp Account ID>
export default async function handler(req, res) {
  const waba = String(req.query.waba || '');
  if (!/^\d{6,25}$/.test(waba)) return res.status(400).send('Add ?waba= followed by the WhatsApp Account ID');
  const token = (Object.values(JSON.parse(process.env.DOCTORS || '{}'))[0] || {}).token;
  const r = await fetch(`https://graph.facebook.com/v21.0/${waba}/subscribed_apps`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  res.status(r.status).send(await r.text());
}
