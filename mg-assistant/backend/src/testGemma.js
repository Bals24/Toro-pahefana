require('dotenv').config();

const API_KEY = process.env.GOOGLE_AI_API_KEY;
const MODEL = process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it';

if (!API_KEY) {
  console.error('❌ GOOGLE_AI_API_KEY manquant dans .env');
  process.exitCode = 1;
} else {
  const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

  async function test() {
    console.log(`Test d'appel à ${MODEL}...\n`);

    const res = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Bonjour, réponds en une phrase : qui es-tu ?' }] }],
        generationConfig: {
          thinkingConfig: { thinkingLevel: 'minimal' },
          maxOutputTokens: 1024,
        },
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error('❌ Échec — réponse HTTP', res.status);
      console.error(JSON.stringify(data, null, 2));
      process.exitCode = 1;
      return;
    }

    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    // On ignore les parties marquées "thought": true — on ne garde que la réponse finale
    const text = parts.filter((p) => !p.thought).map((p) => p.text).join('').trim();

    if (!text) {
      console.error('⚠ Pas de texte final. Raison :', candidate?.finishReason);
      console.error(JSON.stringify(data, null, 2));
      process.exitCode = 1;
      return;
    }

    console.log('✔ Ça fonctionne. Réponse de Gemma :\n');
    console.log(text);
  }

  test().catch((err) => {
    console.error('❌ Erreur réseau ou autre :', err.message);
    process.exitCode = 1;
  });
}