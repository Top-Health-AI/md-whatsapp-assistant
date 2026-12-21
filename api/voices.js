// Pre-recorded voice replies, per WhatsApp phone_number_id.
// Each audio file goes in the repo's voice/ folder (served at https://md-whatsapp-assistant.vercel.app/voice/<file>).
// Use .ogg (Opus) files so WhatsApp shows them as voice notes.
// id: short name, lowercase, no spaces. topic: the question this snippet answers, in plain words.
export const VOICES = {
  "716464294883799": {
    // horaires: { file: "horaires.ogg", topic: "Horaires d'ouverture du cabinet" },
  },
};

// Added to the bot's prompt when the doctor has snippets.
export const VOICE_RULES = (list) => `

RÉPONSES VOCALES
Le docteur a enregistré des réponses vocales pour ces sujets :
${Object.entries(list).map(([id, v]) => `- ${id} : ${v.topic}`).join('\n')}
Si le message du patient porte uniquement sur l'un de ces sujets, n'écris rien d'autre que la balise [VOCAL:id] (par exemple [VOCAL:${Object.keys(list)[0] || 'horaires'}]). Le message vocal sera envoyé à ta place.
Si le patient pose aussi une autre question, ou s'il s'agit d'une urgence, réponds par écrit comme d'habitude, sans balise vocale.`;
