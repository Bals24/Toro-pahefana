// Charge data/fiches.json dans PostgreSQL et génère les embeddings.
// Usage : node db/seed.js
// Variables d'env requises : DATABASE_URL, GOOGLE_AI_API_KEY

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const GOOGLE_AI_API_KEY = process.env.GOOGLE_AI_API_KEY;
const EMBED_URL = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${GOOGLE_AI_API_KEY}`;

async function getEmbedding(text) {
  const res = await fetch(EMBED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'models/text-embedding-004',
      content: { parts: [{ text }] },
    }),
  });
  const data = await res.json();
  if (!data.embedding) {
    throw new Error('Échec embedding: ' + JSON.stringify(data));
  }
  return data.embedding.values; // array of floats
}

function ficheToText(fiche) {
  return [
    fiche.titre,
    fiche.categorie,
    fiche.description,
    ...(fiche.pieces_requises || []),
    fiche.lieu || '',
    fiche.cout || '',
    fiche.delai || '',
  ].join('. ');
}

async function seed() {
  const fichesPath = path.join(__dirname, '..', 'data', 'fiches.json');
  const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));

  for (const fiche of fiches) {
    const verifie = !fiche.note; // marque non-vérifiée si une note d'avertissement existe

    await pool.query(
      `INSERT INTO fiches (id, titre, categorie, description, pieces_requises, lieu, cout, delai, contact, documents_delivres, note, source_url, langue_source, verifie)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO UPDATE SET
         titre=EXCLUDED.titre, description=EXCLUDED.description, pieces_requises=EXCLUDED.pieces_requises,
         lieu=EXCLUDED.lieu, cout=EXCLUDED.cout, delai=EXCLUDED.delai, note=EXCLUDED.note, verifie=EXCLUDED.verifie`,
      [
        fiche.id, fiche.titre, fiche.categorie, fiche.description,
        JSON.stringify(fiche.pieces_requises || []),
        fiche.lieu || null, fiche.cout || null, fiche.delai || null,
        fiche.contact || null, fiche.documents_delivres || null,
        fiche.note || null, fiche.source_url, fiche.langue_source || 'fr', verifie,
      ]
    );

    const embedding = await getEmbedding(ficheToText(fiche));
    const vectorLiteral = `[${embedding.join(',')}]`;

    await pool.query(
      `INSERT INTO fiche_embeddings (fiche_id, embedding) VALUES ($1, $2)
       ON CONFLICT (fiche_id) DO UPDATE SET embedding = EXCLUDED.embedding`,
      [fiche.id, vectorLiteral]
    );

    console.log(`✔ Fiche indexée : ${fiche.id}${verifie ? '' : '  [NON VÉRIFIÉE — à compléter]'}`);
  }

  console.log(`\nTerminé : ${fiches.length} fiches chargées.`);
  await pool.end();
}

seed().catch((err) => {
  console.error('Erreur de seed :', err);
  process.exit(1);
});
