import { BOT1, CABINET } from '../prompt.js';
import { VOICES, VOICE_RULES } from './voices.js';
import { PRACTICES } from '../practices/index.js';

// One deployment can serve many doctors: config per WhatsApp phone_number_id.
// DOCTORS env var (JSON): { "<phone_number_id>": { "token": "...", "geminiKey": "...", "cabinet": "practice details (optional)", "prompt": "optional override", "exclude": ["2126..."] } }
const doctors = () => { const base = JSON.parse(process.env.DOCTORS || '{}'); const first = Object.values(base)[0] || {}; const all = { ...base }; for (const [id, prompt] of Object.entries(PRACTICES)) all[id] = { token: first.token, geminiKey: first.geminiKey, prompt }; return all; };
const GRAPH = 'https://graph.facebook.com/v25.0';
const BASE = process.env.PUBLIC_URL || 'https://md-whatsapp-assistant.vercel.app'; // where the voice/ files are served
const history = new Map(); // customer -> last turns
const seen = new Set(); // message ids already handled (Meta can send the same message twice)

async function gemini(key, system, turns) {
  const models = [...new Set([process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'])];
  let last;
  for (const model of models) {
    const config = { temperature: 0.3, maxOutputTokens: 400 };
    if (model.startsWith('gemini-2.5')) config.thinkingConfig = { thinkingBudget: 0 }; // 2.5 models: no "thinking", faster
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: turns, generationConfig: config })
      });
      const j = await r.json();
      if (r.ok) return j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      last = j; console.error('gemini', model, r.status);
      if (![429, 500, 503].includes(r.status)) break; // model unknown or refused: go to the next model
      await new Promise(s => setTimeout(s, 1000)); // model busy: wait 1 s and retry once
    }
  }
  throw new Error(JSON.stringify(last));
}

async function send(phoneId, token, to, text) {
  const r = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } })
  });
  if (!r.ok) console.error('send failed', await r.text());
}

async function sendAudio(phoneId, token, to, url) {
  const r = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'audio', audio: { link: url } })
  });
  if (!r.ok) console.error('audio send failed', await r.text());
  return r.ok;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const q = req.query;
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === process.env.VERIFY_TOKEN) return res.status(200).send(q['hub.challenge']);
    return res.status(403).send('forbidden');
  }
  try {
    for (const entry of req.body?.entry || []) for (const ch of entry.changes || []) {
      const v = ch.value || {}; const phoneId = v.metadata?.phone_number_id; const doc = doctors()[phoneId];
      if (!doc) continue;
      // Messages the doctor sends himself from the WhatsApp Business app: ignored, the bot never pauses
      if (ch.field === 'smb_message_echoes') continue;
      for (const m of v.messages || []) {
        if (seen.has(m.id)) continue; // same message delivered again: already answered
        seen.add(m.id); if (seen.size > 1000) seen.clear();
        if (Date.now() / 1000 - Number(m.timestamp) > 120) continue; // older than 2 minutes: late redelivery, no reply
        const from = m.from;
        if ((doc.exclude || []).includes(from)) continue;
        if (m.type !== 'text') continue; // voice notes, photos, documents: left for the doctor, no reply
        const h = history.get(from) || []; h.push({ role: 'user', parts: [{ text: m.text.body }] });
        const voices = VOICES[phoneId] || {};
        const system = (doc.prompt || (doc.cabinet ? CABINET(doc.cabinet) : BOT1)) + (Object.keys(voices).length ? VOICE_RULES(voices) : '');
        let reply = await gemini(doc.geminiKey, system, h.slice(-8));
        // [VOCAL:id]: the doctor's recorded answer is sent alone, no text (never for an emergency)
        const vm = /\[VOCAL:([\w-]+)\]/.exec(reply);
        if (vm && voices[vm[1]] && !/\[URGENCE\]/.test(reply)) {
          if (await sendAudio(phoneId, doc.token, from, `${BASE}/voice/${voices[vm[1]].file}`)) {
            h.push({ role: 'model', parts: [{ text: `[Message vocal envoyé : ${voices[vm[1]].topic}]` }] }); history.set(from, h.slice(-8));
            continue;
          }
          reply = '[TRANSFERT]'; // audio failed: leave it to the doctor rather than send nothing useful
        }
        reply = reply.replace(/\[VOCAL:[^\]]*\]/g, '').trim() || '[TRANSFERT]'; // unknown snippet id: treated as a transfer
        // [TRANSFERT]: the bot can't answer -> it sends nothing, the doctor answers himself
        if (/\[TRANSFERT\]/.test(reply) && !/\[URGENCE\]/.test(reply)) { h.push({ role: 'model', parts: [{ text: '[TRANSFERT]' }] }); history.set(from, h.slice(-8)); continue; }
        reply = reply.replace(/\[(TRANSFERT|URGENCE)\]/g, '').trim();
        if (!reply) continue;
        h.push({ role: 'model', parts: [{ text: reply }] }); history.set(from, h.slice(-8));
        await send(phoneId, doc.token, from, reply);
      }
    }
  } catch (e) { console.error(e); }
  res.status(200).send('ok');
}
