// ÉTAPE 3 — Structuration des pages brutes en fiches JSON exploitables par le RAG
// Version ULTIME avec retry automatique et prompt optimisé

const fs = require('fs');
const path = require('path');

const API_KEY = process.env.GOOGLE_AI_API_KEY;
if (!API_KEY) {
  console.error('❌ GOOGLE_AI_API_KEY manquant. Ex: set GOOGLE_AI_API_KEY=ta_cle');
  process.exit(1);
}

const MODEL = process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it';
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

const RAW_DIR = 'raw';
const OUTPUT = path.join('..', 'data', 'fiches_scraped.json');
const DELAY_MS = 1500;
const MAX_RETRIES = 2; // Nombre de tentatives en cas d'échec
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CATEGORIES_FIXES = [
  'Santé', 'Citoyenneté et état civil', 'Éducation et emploi', 'Habitat et foncier',
  'Conduite et transport', 'Sécurité et justice', 'Entreprises et industries', 'Fiscalité',
  'Fonction publique', 'Tourisme et voyage', 'Agriculture et élevage', 'Découverte de Madagascar',
  'Doléances', 'Non catégorisé'
];

// Prompt simplifié et direct pour maximiser le succès
const SYSTEM_PROMPT = `Extrais les informations de ce texte administratif malgache au format JSON.

RÈGLES :
- Réponds UNIQUEMENT avec un objet JSON valide (commence par {, finit par })
- N'invente aucune information. Si une info manque, utilise null ou []
- "categorie" doit être EXACTEMENT l'une de : ${CATEGORIES_FIXES.join(', ')}
- Si aucune catégorie ne correspond, utilise "Non catégorisé"

Format JSON :
{
  "type_dossier": "nom de la démarche",
  "categorie": "catégorie de la liste",
  "description": "résumé en 2-3 phrases",
  "pieces_requises": ["document1", "document2"],
  "lieu": "où faire la démarche",
  "cout": "montant ou null",
  "delai": "délai ou null",
  "contact": "contact ou null",
  "champs_manquants": ["infos manquantes importantes"]
}`;

async function callGemma(rawData) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{
          text: `${SYSTEM_PROMPT}\n\nTITRE : ${rawData.title}\n\nTEXTE À ANALYSER :\n${rawData.raw_text.slice(0, 5000)}`,
        }],
      }],
      generationConfig: { 
        response_mime_type: 'application/json',
        temperature: 0.0 
      },
    }),
  });

  if (!res.ok) throw new Error(`Erreur API (${res.status})`);

  const data = await res.json();
  let raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error('Réponse vide');

  // Extraction du JSON : cherche le premier { et le dernier }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  
  if (start !== -1 && end !== -1 && end > start) {
    raw = raw.substring(start, end + 1);
    return JSON.parse(raw);
  }
  
  throw new Error('Pas de JSON valide trouvé');
}

async function structureOne(rawData) {
  let lastError;
  
  // Retry automatique : jusqu'à MAX_RETRIES tentatives
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await callGemma(rawData);
      
      // Validation de la catégorie
      if (result.categorie && !CATEGORIES_FIXES.includes(result.categorie)) {
        result.categorie = 'Non catégorisé';
      }
      
      return result;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        console.log(`  ↻ Tentative ${attempt}/${MAX_RETRIES} échouée, nouvelle tentative...`);
        await sleep(2000); // Pause avant retry
      }
    }
  }
  
  throw lastError;
}

async function structure() {
  if (!fs.existsSync(RAW_DIR)) {
    console.error(`❌ Dossier ${RAW_DIR} introuvable.`);
    process.exit(1);
  }

  const files = fs.readdirSync(RAW_DIR).filter((f) => f.endsWith('.json'));
  console.log(`📦 ${files.length} pages brutes à structurer.\n`);

  const fiches = [];
  let successCount = 0;
  let fallbackCount = 0;

  for (const file of files) {
    const rawData = JSON.parse(fs.readFileSync(path.join(RAW_DIR, file), 'utf-8'));

    if (!rawData.raw_text || rawData.raw_text.length < 100) {
      console.warn(`⚠ Contenu trop court, ignoré : ${rawData.slug}`);
      continue;
    }

    try {
      const structured = await structureOne(rawData);
      const incomplet = structured.champs_manquants?.length > 0;

      fiches.push({
        id: rawData.slug,
        type_dossier: structured.type_dossier || rawData.title,
        categorie: CATEGORIES_FIXES.includes(structured.categorie) ? structured.categorie : 'Non catégorisé',
        description: structured.description || 'Description non disponible.',
        pieces_requises: Array.isArray(structured.pieces_requises) ? structured.pieces_requises : [],
        lieu: structured.lieu,
        cout: structured.cout,
        delai: structured.delai,
        contact: structured.contact,
        note: incomplet ? `À vérifier : ${structured.champs_manquants.join(', ')}` : null,
        verifie: false,
        source_url: rawData.url,
        langue_source: 'fr',
        scraped_at: rawData.scraped_at,
      });
      console.log(`✔ Structuré : ${rawData.slug} → [${fiches[fiches.length-1].categorie}]${incomplet ? ' ⚠' : ''}`);
      successCount++;

    } catch (err) {
      console.warn(`⚠ Échec IA sur ${rawData.slug} après ${MAX_RETRIES} tentatives. Fiche en attente de vérification manuelle.`);
      fiches.push({
        id: rawData.slug,
        type_dossier: rawData.title,
        categorie: 'Non catégorisé',
        description: 'L\'extraction automatique a échoué. Veuillez vérifier la source manuellement.',
        pieces_requises: [],
        lieu: null,
        cout: null,
        delai: null,
        contact: null,
        note: "ÉCHEC EXTRACTION IA : Le texte source est probablement vide ou mal formaté.",
        verifie: false,
        source_url: rawData.url,
        langue_source: 'fr',
        scraped_at: rawData.scraped_at,
      });
      fallbackCount++;
    }

    await sleep(DELAY_MS);
  }

  const outputDir = path.dirname(OUTPUT);
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  fs.writeFileSync(OUTPUT, JSON.stringify(fiches, null, 2));
  
  console.log('\n' + '='.repeat(60));
  console.log('🎉 TRAITEMENT TERMINÉ');
  console.log(`✅ Structurées avec succès : ${successCount}`);
  console.log(`⚠ En attente de vérification manuelle : ${fallbackCount}`);
  console.log(`📂 Fichier sauvegardé : ${OUTPUT}`);
  console.log('='.repeat(60));
}

structure().catch((err) => {
  console.error('💥 Erreur fatale :', err);
  process.exit(1);
});