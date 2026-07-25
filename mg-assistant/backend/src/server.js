require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { retrieveFiches } = require('./retrieval');
const { generateFromContext, identifyDocumentType, decideProcedure } = require('./gemmaClient');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const NO_MATCH_RESPONSE = {
  resume: "Cette démarche n'est pas encore dans notre base vérifiée. Merci de vous rapprocher du fokontany ou du service compétent le plus proche pour obtenir une information fiable.",
  pieces_a_apporter: [],
  lieu: null,
  cout: null,
  delai: null,
  niveau_confiance: 'non_couvert',
  texte_malgache: "Tsy mbola ao anatin'ny angona voamarina ity dilana ity. Mifandraisa amin'ny fokontany na ny sampandraharaha mahefa akaiky indrindra.",
};

// --- MODE A : j'ai un document (photo) ---
// Pipeline complet : Photo → Vision → Identification → Décision de démarche → RAG → Explication + Checklist FR/MG
app.post('/analyze-document', async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 requis' });

    // Étape 1 : Gemma Vision identifie le document
    const documentType = await identifyDocumentType(imageBase64);

    // Étape 2 : Gemma décide quelle démarche rechercher (raisonnement, pas juste répétition)
    const demarcheIdentifiee = await decideProcedure(documentType);

    // Étape 3 : RAG — recherche des fiches pertinentes pour cette démarche
    const fiches = await retrieveFiches(demarcheIdentifiee);

    if (fiches.length === 0) {
      return res.json({ documentType, demarcheIdentifiee, ...NO_MATCH_RESPONSE });
    }

    // Étape 4 : génération de l'explication + checklist, ancrée dans le contexte
    const result = await generateFromContext({
      userQuestion: `Le document identifié est : "${documentType}". La démarche à effectuer est : "${demarcheIdentifiee}". Explique ce que c'est et ce que la personne doit faire.`,
      contextFiches: fiches,
      imageBase64,
    });

    res.json({
      documentType,
      demarcheIdentifiee,
      sources: fiches.map((f) => f.source_url),
      ...result,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// --- MODE B : je veux obtenir un document ---
app.post('/find-procedure', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'query requis' });

    const fiches = await retrieveFiches(query);

    if (fiches.length === 0) {
      return res.json(NO_MATCH_RESPONSE);
    }

    const result = await generateFromContext({
      userQuestion: `L'utilisateur veut savoir comment obtenir : "${query}". Explique où aller, quelles pièces apporter, le coût et le délai.`,
      contextFiches: fiches,
    });

    res.json({ sources: fiches.map((f) => f.source_url), ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Backend démarré sur le port ${PORT}`));