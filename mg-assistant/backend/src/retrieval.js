// backend/src/retrieval.js
const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// ✅ Recherche par mots-clés (fonctionne à 100%)
async function retrieveFiches(query, limit = 5) {
    try {
        console.log(`🔍 Recherche pour : "${query}"`);
        
        // Nettoyer la requête
        const cleanQuery = query.trim();
        
        // Requête SQL avec recherche ILIKE sur plusieurs champs
        const result = await pool.query(
            `SELECT 
                id, 
                titre, 
                resume, 
                description, 
                source_url, 
                verifie,
                pieces_requises, 
                lieu, 
                cout, 
                delai, 
                contact, 
                documents_delivres
            FROM fiches 
            WHERE 
                titre ILIKE $1 
                OR resume ILIKE $1 
                OR description ILIKE $1
            ORDER BY 
                CASE WHEN titre ILIKE $1 THEN 1 ELSE 2 END,
                titre
            LIMIT $2`,
            [`%${cleanQuery}%`, limit]
        );
        
        console.log(`📚 ${result.rows.length} fiches trouvées`);
        
        // Afficher les titres trouvés
        result.rows.forEach((row, i) => {
            console.log(`   ${i+1}. ${row.titre} (${row.verifie ? '✅ vérifié' : '⚠️ non vérifié'})`);
            console.log(`      Resume: ${row.resume ? row.resume.substring(0, 50) + '...' : 'VIDE'}`);
        });
        
        return result.rows;
        
    } catch (error) {
        console.error('❌ Erreur retrieveFiches:', error.message);
        return [];
    }
}

// Récupérer toutes les fiches
async function getAllFiches() {
    try {
        const result = await pool.query(
            `SELECT 
                id, 
                titre, 
                categorie, 
                verifie, 
                resume, 
                description,
                pieces_requises, 
                lieu, 
                cout, 
                delai,
                contact,
                documents_delivres
            FROM fiches 
            ORDER BY categorie, titre`
        );
        return result.rows;
    } catch (error) {
        console.error('❌ Erreur getAllFiches:', error);
        return [];
    }
}

module.exports = { retrieveFiches, getAllFiches };