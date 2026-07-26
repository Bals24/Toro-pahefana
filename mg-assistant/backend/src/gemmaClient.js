// Client pour l'API Gemma via Google AI Studio.
// Nécessite GOOGLE_AI_API_KEY dans les variables d'environnement.

const API_KEY = process.env.GOOGLE_AI_API_KEY;
const MODEL = process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it';
const BASE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

// ============================================================
// 1. EXTRACTION DU TEXTE
// ============================================================
function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  let text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  text = text.replace(/[\u0000-\u001F\u007F-\u009F]/g, '');
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    text = jsonMatch[1];
  }
  return text;
}

// ============================================================
// 2. SYSTEM PROMPT
// ============================================================
const SYSTEM_PROMPT = `Tu es un assistant administratif malgache expert.

RÈGLES D'OR :
1. Réponds UNIQUEMENT avec les informations des fiches fournies.
2. Ne JAMAIS inventer.
3. Structure JSON stricte.
4. Si info manquante → null ou "Non spécifié".

FORMAT JSON OBLIGATOIRE :
{
  "resume": "...",
  "pieces_a_apporter": ["...", "..."],
  "lieu": "...",
  "cout": "...",
  "delai": "...",
  "niveau_confiance": "verifie" | "a_confirmer",
  "texte_malgache": "...",
  "contact": "...",
  "documents_delivres": "..."
}`;

// ============================================================
// 3. RETRY
// ============================================================
async function fetchWithRetry(url, options, maxRetries = 3, delay = 2000) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      const data = await response.json();
      if (response.ok) return data;
      if (response.status === 429) {
        const waitTime = delay * attempt;
        console.log(`⏳ Rate limit, attente ${waitTime}ms...`);
        await new Promise(r => setTimeout(r, waitTime));
        continue;
      }
      throw new Error(`API Error: ${data.error?.message || 'Unknown error'}`);
    } catch (error) {
      lastError = error;
      console.log(`⚠️ Tentative ${attempt}/${maxRetries} échouée: ${error.message}`);
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

// ============================================================
// 4. GÉNÉRATION GEMMA
// ============================================================
async function generateFromContext({ userQuestion, contextFiches, imageBase64 = null }) {
  console.log('🤖 Début génération Gemma...');
  const startTime = Date.now();
  
  try {
    const contextText = contextFiches
      .slice(0, 3)
      .map((f) => {
        const pieces = Array.isArray(f.pieces_requises) ? f.pieces_requises.join(', ') : 'Non spécifié';
        return `--- FICHE: ${f.titre} ---
Résumé: ${f.resume || 'Non spécifié'}
Description: ${f.description || 'Non spécifié'}
Pièces: ${pieces}
Lieu: ${f.lieu || 'Non spécifié'}
Coût: ${f.cout || 'Non spécifié'}
Délai: ${f.delai || 'Non spécifié'}
Vérifiée: ${f.verifie ? 'OUI' : 'NON'}`;
      })
      .join('\n\n');

    const fullPrompt = `${SYSTEM_PROMPT}

CONTEXTE (FICHES DISPONIBLES) :
${contextText}

QUESTION : ${userQuestion}

RÉPONDS UNIQUEMENT EN JSON VALIDE.`;

    const parts = [{ text: fullPrompt }];
    if (imageBase64) {
      parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });
    }

    const data = await fetchWithRetry(BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          response_mime_type: 'application/json',
          thinkingConfig: { thinkingLevel: 'minimal' },
          maxOutputTokens: 2048,
          temperature: 0.2,
        },
      }),
    });

    const raw = extractText(data);
    console.log(`📝 Gemma a répondu en ${Date.now() - startTime}ms`);
    
    if (!raw) {
      console.log('⚠️ Réponse vide, fallback sur données brutes');
      return createFallbackResponse(contextFiches);
    }

    try {
      const parsed = JSON.parse(raw);
      return validateAndCompleteResponse(parsed, contextFiches);
    } catch (jsonError) {
      console.log('⚠️ Erreur JSON, tentative de récupération...');
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          return validateAndCompleteResponse(parsed, contextFiches);
        } catch (e) {
          console.log('❌ Récupération JSON échouée');
        }
      }
      return createFallbackResponse(contextFiches);
    }
    
  } catch (error) {
    console.error('❌ Erreur Gemma:', error.message);
    return createFallbackResponse(contextFiches);
  }
}

// ============================================================
// 5. VALIDATION
// ============================================================
function validateAndCompleteResponse(parsed, contextFiches) {
  const fiche = contextFiches[0] || {};
  return {
    resume: parsed.resume || fiche.resume || "Information disponible",
    pieces_a_apporter: Array.isArray(parsed.pieces_a_apporter) ? parsed.pieces_a_apporter : (fiche.pieces_requises || []),
    lieu: parsed.lieu || fiche.lieu || "Consultez le fokontany local",
    cout: parsed.cout || fiche.cout || "À confirmer sur place",
    delai: parsed.delai || fiche.delai || "Variable selon le service",
    niveau_confiance: parsed.niveau_confiance || (fiche.verifie ? 'verifie' : 'a_confirmer'),
    texte_malgache: parsed.texte_malgache || "Mifandraisa amin'ny fokontany akaiky indrindra.",
    contact: parsed.contact || fiche.contact || null,
    documents_delivres: parsed.documents_delivres || fiche.documents_delivres || null
  };
}

// ============================================================
// 6. FALLBACK
// ============================================================
function createFallbackResponse(contextFiches) {
  const fiche = contextFiches[0] || {};
  return {
    resume: fiche.resume || "Information disponible dans les sources consultées.",
    pieces_a_apporter: Array.isArray(fiche.pieces_requises) ? fiche.pieces_requises : [],
    lieu: fiche.lieu || "Consultez le fokontany local",
    cout: fiche.cout || "À confirmer sur place",
    delai: fiche.delai || "Variable selon le service",
    niveau_confiance: fiche.verifie ? 'verifie' : 'a_confirmer',
    texte_malgache: "Mifandraisa amin'ny fokontany akaiky indrindra.",
    contact: fiche.contact || null,
    documents_delivres: fiche.documents_delivres || null,
    gemma_fallback: true
  };
}

// ============================================================
// 7. EMBEDDING
// ============================================================
async function embedText(text) {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/embedding-001:embedContent?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/embedding-001',
          content: { parts: [{ text: text.substring(0, 2000) }] },
          outputDimensionality: 768,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('❌ Erreur embedding:', data);
      return null;
    }

    return data.embedding?.values || null;
  } catch (error) {
    console.error('❌ Erreur embedText:', error.message);
    return null;
  }
}

// ============================================================
// 8. VISION AMÉLIORÉE
// ============================================================
async function identifyDocumentType(imageBase64) {
  console.log('🔍 Gemma Vision - analyse de l\'image...');
  
  try {
    const data = await fetchWithRetry(BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { 
              text: `Analyse cette photo de document administratif malgache.

IDENTIFIE avec précision :
1. Le type de document (CIN, passeport, acte de naissance, acte de mariage, permis de conduire, etc.)
2. L'état du document (valide, périmé, endommagé)

Réponds UNIQUEMENT avec le nom du document. Exemples : "Carte Nationale d'Identité", "Passeport", "Acte de naissance".`
            },
            { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
          ],
        }],
        generationConfig: {
          thinkingConfig: { thinkingLevel: 'minimal' },
          maxOutputTokens: 64,
          temperature: 0.1,
        },
      }),
    });
    const result = extractText(data);
    console.log(`   ✅ Document identifié : "${result}"`);
    return result || "Document non identifié";
  } catch (error) {
    console.error('❌ Erreur identifyDocumentType:', error.message);
    return "Document non identifié (erreur)";
  }
}

// ============================================================
// 9. RAISONNEMENT AVEC MAPPING (CORRIGÉ)
// ============================================================
async function decideProcedure(documentType) {
  console.log('🧠 Gemma Reasoning - détermination de la démarche...');
  
  // 🔥 MAPPING EXACT pour garantir la recherche
  const mapping = {
    'carte nationale d\'identité': 'cin',
    'cin': 'cin',
    'carte d\'identité': 'cin',
    'passeport': 'passeport',
    'acte de naissance': 'acte-naissance',
    'acte de mariage': 'acte-mariage',
    'permis de conduire': 'permis-conduire',
    'permis': 'permis-conduire',
    'casier judiciaire': 'casier-judiciaire',
    'bulletin n°3': 'casier-judiciaire'
  };
  
  // Vérifier le mapping
  const docLower = documentType.toLowerCase();
  for (const [key, value] of Object.entries(mapping)) {
    if (docLower.includes(key)) {
      console.log(`   ✅ Mapping direct : "${key}" → "${value}"`);
      return value;
    }
  }
  
  // Si pas de mapping, on demande à Gemma
  try {
    const data = await fetchWithRetry(BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{
            text: `Document identifié : "${documentType}".

IDs disponibles dans la base :
- "cin" = Carte Nationale d'Identité
- "passeport" = Passeport
- "acte-naissance" = Acte de naissance
- "acte-mariage" = Acte de mariage
- "permis-conduire" = Permis de conduire
- "casier-judiciaire" = Casier judiciaire

Quel ID correspond à "${documentType}" ?
Réponds UNIQUEMENT avec l'ID, rien d'autre.`
          }],
        }],
        generationConfig: {
          thinkingConfig: { thinkingLevel: 'minimal' },
          maxOutputTokens: 32,
          temperature: 0.1,
        },
      }),
    });
    const result = extractText(data);
    console.log(`   ✅ ID trouvé : "${result}"`);
    
    // Vérifier que le résultat est un ID valide
    const validIds = ['cin', 'passeport', 'acte-naissance', 'acte-mariage', 'permis-conduire', 'casier-judiciaire'];
    if (validIds.includes(result)) {
      return result;
    }
    return `demande de ${documentType}`;
  } catch (error) {
    console.error('❌ Erreur decideProcedure:', error.message);
    return `demande de ${documentType}`;
  }
}

// ============================================================
// 10. EXPORTS
// ============================================================
module.exports = { 
  generateFromContext, 
  embedText, 
  identifyDocumentType, 
  decideProcedure 
};