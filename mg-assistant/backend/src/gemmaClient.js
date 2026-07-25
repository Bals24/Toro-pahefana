// Client pour l'API Gemma via Google AI Studio.
// Nécessite GOOGLE_AI_API_KEY dans les variables d'environnement.

const API_KEY = process.env.GOOGLE_AI_API_KEY;
const MODEL = process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it';
const BASE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
const EMBED_URL = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${API_KEY}`;

// Extrait le texte final d'une réponse Gemma, en ignorant les parties "thought" (raisonnement interne)
function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
}

// --- Le garde-fou anti-hallucination ---
const SYSTEM_PROMPT = `Tu es un assistant qui aide les citoyens malgaches à comprendre et effectuer des démarches administratives.

RÈGLES STRICTES :
1. Réponds UNIQUEMENT à partir des informations fournies dans le CONTEXTE ci-dessous. N'invente jamais une information (pièce requise, coût, lieu, délai) qui n'est pas explicitement dans le contexte.
2. Si le contexte ne contient pas l'information demandée, ou si la fiche est marquée comme "non vérifiée", dis-le clairement et oriente l'utilisateur vers le fokontany ou le service compétent pour confirmer sur place. Ne complète JAMAIS les détails manquants par supposition.
3. Utilise un langage simple, des phrases courtes, sans jargon administratif.
4. Structure toujours ta réponse en JSON avec les champs : resume, pieces_a_apporter, lieu, cout, delai, niveau_confiance ("verifie" ou "a_confirmer"), texte_malgache.
5. Le champ texte_malgache doit contenir une traduction/adaptation en malgache simple du résumé et de la checklist.`;

async function generateFromContext({ userQuestion, contextFiches, imageBase64 = null }) {
  const contextText = contextFiches
    .map((f) => `--- Fiche: ${f.titre} (source: ${f.source_url}, vérifiée: ${f.verifie}) ---
${JSON.stringify(f, null, 2)}`)
    .join('\n\n');

  const parts = [
    { text: `${SYSTEM_PROMPT}\n\nCONTEXTE (fiches disponibles) :\n${contextText}\n\nQUESTION DE L'UTILISATEUR :\n${userQuestion}\n\nRéponds au format JSON demandé.` },
  ];

  if (imageBase64) {
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });
  }

  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        response_mime_type: 'application/json',
        thinkingConfig: { thinkingLevel: 'minimal' },
        maxOutputTokens: 2048,
      },
    }),
  });

  const data = await res.json();
  const raw = extractText(data);
  if (!raw) throw new Error('Réponse Gemma vide ou inattendue : ' + JSON.stringify(data));

  try {
    return JSON.parse(raw);
  } catch {
    return { resume: raw, niveau_confiance: 'a_confirmer' };
  }
}

async function embedText(text) {
  const res = await fetch(EMBED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'models/text-embedding-004',
      content: { parts: [{ text }] },
    }),
  });
  const data = await res.json();
  return data.embedding.values;
}

// ÉTAPE 1 : identifier le type de document à partir d'une photo
async function identifyDocumentType(imageBase64) {
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: 'Identifie précisément le type de document administratif malgache sur cette photo (ex: acte de naissance, CIN, avis fiscal, certificat foncier...). Si le document semble périmé, endommagé, ou incomplet, précise-le aussi. Réponds uniquement avec une description courte du document, rien d\'autre.' },
          { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
        ],
      }],
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'minimal' },
        maxOutputTokens: 256,
      },
    }),
  });
  const data = await res.json();
  return extractText(data);
}

// ÉTAPE 2 (NOUVEAU) : Gemma décide quelle démarche rechercher à partir du document identifié
// Ce n'est PAS juste répéter le type de document — c'est un vrai raisonnement :
// ex. "CIN périmée" → démarche = "renouvellement de la CIN", pas "obtenir une CIN"
async function decideProcedure(documentType) {
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{
          text: `Le document identifié est : "${documentType}".

Détermine la démarche administrative précise que l'utilisateur doit effectuer ensuite. Exemples de démarches possibles : "obtenir un acte de naissance", "renouveler la CIN", "payer l'impôt foncier", "obtenir un certificat foncier", "faire une mutation foncière par vente".

Si le document semble périmé ou nécessite un renouvellement, la démarche doit refléter ce renouvellement, pas l'obtention initiale.

Réponds uniquement avec le nom court de la démarche, sans explication.`,
        }],
      }],
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'minimal' },
        maxOutputTokens: 128,
      },
    }),
  });
  const data = await res.json();
  return extractText(data);
}

module.exports = { generateFromContext, embedText, identifyDocumentType, decideProcedure };