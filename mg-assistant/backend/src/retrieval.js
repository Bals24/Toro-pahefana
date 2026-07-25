const { Pool } = require('pg');
const { embedText } = require('./gemmaClient');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Retourne les N fiches les plus proches sémantiquement de la requête.
// threshold : distance cosinus max acceptée — au-delà, on considère qu'il n'y a pas de match fiable
async function retrieveFiches(query, { topK = 3, threshold = 0.35 } = {}) {
  const queryEmbedding = await embedText(query);
  const vectorLiteral = `[${queryEmbedding.join(',')}]`;

  const { rows } = await pool.query(
    `SELECT f.*, (fe.embedding <=> $1) AS distance
     FROM fiche_embeddings fe
     JOIN fiches f ON f.id = fe.fiche_id
     ORDER BY fe.embedding <=> $1
     LIMIT $2`,
    [vectorLiteral, topK]
  );

  // On ne garde que les résultats suffisamment proches — sinon on préfère dire "je ne sais pas"
  const relevant = rows.filter((r) => r.distance <= threshold);

  return relevant.map((r) => ({
    id: r.id,
    titre: r.titre,
    categorie: r.categorie,
    description: r.description,
    pieces_requises: r.pieces_requises,
    lieu: r.lieu,
    cout: r.cout,
    delai: r.delai,
    contact: r.contact,
    note: r.note,
    verifie: r.verifie,
    source_url: r.source_url,
    distance: r.distance,
  }));
}

module.exports = { retrieveFiches };
