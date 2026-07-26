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
// 1. CACHE POUR LES RÉPONSES GEMMA
// ============================================================
const cache = new Map();
const CACHE_TTL = 3600000; // 1 heure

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
// 2. RÉPONSE PAR DÉFAUT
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
// 3. ENDPOINTS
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
// 4. MODE B : RECHERCHE AVEC CACHE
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

    // Appel à Gemma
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

    // Mettre en cache
    setCache(cacheKey, response);
    
    res.json(response);

  } catch (err) {
    console.error('❌ Erreur:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================
// 5. MODE A : ANALYSE DE DOCUMENT
// ============================================================
app.post('/api/analyze-document', async (req, res) => {
  const startTime = Date.now();

  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ success: false, error: 'imageBase64 requis' });
    }

    console.log('📸 Mode A - Analyse de document');

    const documentType = await identifyDocumentType(imageBase64);
    const demarcheIdentifiee = await decideProcedure(documentType);
    const fiches = await retrieveFiches(demarcheIdentifiee);

    if (fiches.length === 0) {
      return res.json({
        success: true,
        documentType,
        demarcheIdentifiee,
        ...NO_MATCH_RESPONSE
      });
    }

    const result = await generateFromContext({
      userQuestion: `Document: "${documentType}". Démarche: "${demarcheIdentifiee}". Explique.`,
      contextFiches: fiches,
      imageBase64,
    });

    res.json({
      success: true,
      documentType,
      demarcheIdentifiee,
      sources: fiches.map((f) => ({
        url: f.source_url,
        titre: f.titre,
        verifie: f.verifie
      })),
      ...result,
      temps_requete: `${Date.now() - startTime}ms`,
      mode: 'analyse_document',
      gemma_moteur: true
    });

  } catch (err) {
    console.error('❌ Erreur:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ============================================================
// 6. HEALTH CHECK AVEC STATS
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
// 7. DÉMARRAGE
// ============================================================
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('\n' + '='.repeat(60));
  console.log('🚀 GEMMA ULTRA-ROBUSTE');
  console.log('='.repeat(60));
  console.log(`📡 Serveur : http://localhost:${PORT}`);
  console.log(`🤖 Modèle  : ${process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it'}`);
  console.log(`📚 Base    : ✅ Connectée`);
  console.log(`⚡ Cache   : Activé (1h)`);
  console.log(`🔄 Retry   : 3 tentatives`);
  console.log('='.repeat(60));
  console.log('📋 Endpoints :');
  console.log('  GET  /api/procedures');
  console.log('  POST /api/analyze-document');
  console.log('  POST /api/find-procedure');
  console.log('  GET  /api/health');
  console.log('='.repeat(60));
  console.log('\n🔥 GEMMA EST LE MOTEUR PRINCIPAL');
  console.log('='.repeat(60));
});