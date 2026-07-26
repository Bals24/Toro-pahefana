require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { retrieveFiches } = require('./retrieval');
const { generateFromContext, identifyDocumentType, decideProcedure } = require('./gemmaClient');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// ============================================================
// CACHE
// ============================================================
const cache = new Map();
const CACHE_TTL = 3600000;

function getCacheKey(query) {
  return query.toLowerCase().trim();
}

function getCached(key) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    return entry.data;
  }
  cache.delete(key);
  return null;
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

// ============================================================
// RÉPONSE PAR DÉFAUT
// ============================================================
const NO_MATCH_RESPONSE = {
  resume: "Cette démarche n'est pas encore dans notre base vérifiée.",
  pieces_a_apporter: [],
  lieu: null,
  cout: null,
  delai: null,
  niveau_confiance: 'non_couvert',
  texte_malgache: "Tsy mbola ao anatin'ny angona voamarina ity dilana ity.",
  sources: []
};

// ============================================================
// ENDPOINT : LISTE DES PROCÉDURES
// ============================================================
app.get('/api/procedures', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, titre, categorie, verifie, resume, description,
              pieces_requises, lieu, cout, delai, contact, documents_delivres, source_url
       FROM fiches ORDER BY categorie, titre`
    );
    res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================
// MODE B : RECHERCHE
// ============================================================
app.post('/api/find-procedure', async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ success: false, error: 'query requis' });
    }

    const cacheKey = getCacheKey(query);
    const cached = getCached(cacheKey);
    
    if (cached) {
      console.log(`⚡ Cache hit pour "${query}"`);
      return res.json({ ...cached, fromCache: true, temps_requete: `${Date.now() - startTime}ms` });
    }

    console.log(`🔍 Mode B - Requête : "${query}"`);

    const fiches = await retrieveFiches(query);
    
    if (fiches.length === 0) {
      return res.json({ success: true, query, ...NO_MATCH_RESPONSE });
    }

    const result = await generateFromContext({
      userQuestion: `L'utilisateur veut savoir comment obtenir : "${query}". Explique la démarche.`,
      contextFiches: fiches,
    });

    const response = {
      success: true,
      query,
      sources: fiches.map((f) => ({
        url: f.source_url,
        titre: f.titre,
        verifie: f.verifie
      })),
      ...result,
      temps_requete: `${Date.now() - startTime}ms`,
      mode: 'recherche_procedure',
      gemma_moteur: true
    };

    setCache(cacheKey, response);
    res.json(response);

  } catch (err) {
    console.error('❌ Erreur:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================
// MODE A : ANALYSE DE DOCUMENT (AMÉLIORÉ)
// ============================================================
app.post('/api/analyze-document', async (req, res) => {
  const startTime = Date.now();
  const steps = [];

  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ success: false, error: 'imageBase64 requis' });
    }

    console.log('\n' + '='.repeat(60));
    console.log('📸 MODE A - ANALYSE DE DOCUMENT');
    console.log('='.repeat(60));

    // ============================================================
    // ÉTAPE 1 : GEMMA VISION
    // ============================================================
    console.log('\n🔍 ÉTAPE 1 : Gemma Vision - Identification du document...');
    steps.push({ etape: 1, nom: 'Gemma Vision', description: 'Analyse de l\'image...', statut: '⏳ En cours' });
    
    const documentType = await identifyDocumentType(imageBase64);
    console.log(`   ✅ Document identifié : "${documentType}"`);
    steps[0].description = `Document identifié : "${documentType}"`;
    steps[0].statut = '✅ OK';

    // ============================================================
    // ÉTAPE 2 : GEMMA RAISONNE (avec mapping)
    // ============================================================
    console.log('\n🧠 ÉTAPE 2 : Gemma Reasoning - Détermination de la démarche...');
    steps.push({ etape: 2, nom: 'Gemma Reasoning', description: 'Détermination de la démarche...', statut: '⏳ En cours' });
    
    const demarcheIdentifiee = await decideProcedure(documentType);
    console.log(`   ✅ Démarche décidée : "${demarcheIdentifiee}"`);
    steps[1].description = `Démarche : "${demarcheIdentifiee}"`;
    steps[1].statut = '✅ OK';

    // ============================================================
    // ÉTAPE 3 : RAG
    // ============================================================
    console.log('\n🔎 ÉTAPE 3 : RAG - Recherche des fiches...');
    steps.push({ etape: 3, nom: 'RAG (Retrieval)', description: 'Recherche en base...', statut: '⏳ En cours' });
    
    const fiches = await retrieveFiches(demarcheIdentifiee);
    console.log(`   ✅ ${fiches.length} fiches trouvées`);
    steps[2].description = `${fiches.length} fiches pertinentes trouvées`;
    steps[2].statut = fiches.length > 0 ? '✅ OK' : '⚠️ Aucune fiche';

    // ============================================================
    // ÉTAPE 4 : GEMMA EXPLIQUE
    // ============================================================
    console.log('\n📝 ÉTAPE 4 : Gemma Generation - Explication...');
    steps.push({ etape: 4, nom: 'Gemma Generation', description: 'Génération de la réponse...', statut: '⏳ En cours' });

    if (fiches.length === 0) {
      console.log('⚠️ Aucune fiche trouvée');
      steps[3].description = 'Aucune fiche disponible';
      steps[3].statut = '⚠️ Sans contexte';
      
      return res.json({
        success: true,
        flow: steps,
        documentType,
        demarcheIdentifiee,
        resume: "Cette démarche n'est pas encore dans notre base vérifiée.",
        pieces_a_apporter: [],
        lieu: "Consultez le fokontany local",
        cout: "À confirmer sur place",
        delai: "Variable selon le service",
        niveau_confiance: 'non_couvert',
        texte_malgache: "Tsy mbola ao anatin'ny angona voamarina ity dilana ity.",
        temps_requete: `${Date.now() - startTime}ms`,
        mode: 'analyse_document',
        gemma_moteur: true
      });
    }

    // Génération avec image en contexte
    const result = await generateFromContext({
      userQuestion: `Document identifié : "${documentType}". 
                     Démarche associée : "${demarcheIdentifiee}".
                     Explique la procédure complète : ce que c'est, où aller, les pièces, le coût, le délai.`,
      contextFiches: fiches,
      imageBase64,
    });
    
    console.log('   ✅ Réponse Gemma générée');
    steps[3].description = 'Réponse générée avec contexte RAG + image';
    steps[3].statut = '✅ OK';

    console.log('\n' + '='.repeat(60));
    console.log('✅ ANALYSE TERMINÉE');
    console.log('='.repeat(60));

    res.json({
      success: true,
      flow: steps,
      documentType,
      demarcheIdentifiee,
      sources: fiches.map((f) => ({
        url: f.source_url,
        titre: f.titre,
        verifie: f.verifie
      })),
      resume: result.resume || fiches[0]?.resume || "Information disponible",
      pieces_a_apporter: result.pieces_a_apporter || fiches[0]?.pieces_requises || [],
      lieu: result.lieu || fiches[0]?.lieu || "Consultez le fokontany local",
      cout: result.cout || fiches[0]?.cout || "À confirmer sur place",
      delai: result.delai || fiches[0]?.delai || "Variable selon le service",
      niveau_confiance: result.niveau_confiance || (fiches[0]?.verifie ? 'verifie' : 'a_confirmer'),
      texte_malgache: result.texte_malgache || "Mifandraisa amin'ny fokontany akaiky indrindra.",
      contact: fiches[0]?.contact || null,
      documents_delivres: fiches[0]?.documents_delivres || null,
      temps_requete: `${Date.now() - startTime}ms`,
      mode: 'analyse_document',
      gemma_moteur: true
    });

  } catch (err) {
    console.error('❌ Erreur:', err);
    res.status(500).json({ 
      success: false, 
      error: err.message,
      temps_requete: `${Date.now() - startTime}ms`
    });
  }
});

// ============================================================
// HEALTH CHECK
// ============================================================
app.get('/api/health', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT COUNT(*) as total FROM fiches');
    res.json({
      status: '✅ OK',
      gemma: '🟢 ready',
      base_donnees: `🟢 ${parseInt(rows[0].total)} fiches`,
      cache: `${cache.size} entrées`,
      modele: process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ status: '❌ Erreur', error: err.message });
  }
});

// ============================================================
// DÉMARRAGE
// ============================================================
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('\n' + '='.repeat(60));
  console.log('🚀 GEMMA - MODE PHOTO AMÉLIORÉ');
  console.log('='.repeat(60));
  console.log(`📡 Serveur : http://localhost:${PORT}`);
  console.log(`🤖 Modèle  : ${process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it'}`);
  console.log(`📚 Base    : ✅ Connectée`);
  console.log(`⚡ Cache   : Activé (1h)`);
  console.log('='.repeat(60));
  console.log('📋 Endpoints :');
  console.log('  GET  /api/procedures');
  console.log('  POST /api/analyze-document  ← GEMMA Vision + Reasoning + Generation');
  console.log('  POST /api/find-procedure');
  console.log('  GET  /api/health');
  console.log('='.repeat(60));
});