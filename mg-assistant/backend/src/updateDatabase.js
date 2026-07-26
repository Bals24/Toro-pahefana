// backend/src/updateDatabase.js
// Met à jour Supabase avec les fiches enrichies

require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Lire les fiches enrichies
const fiches = JSON.parse(fs.readFileSync('../data/fiches_enriched.json', 'utf-8'));

console.log(`📚 ${fiches.length} fiches à mettre à jour`);

async function updateDatabase() {
    let updated = 0;
    
    for (const fiche of fiches) {
        try {
            await pool.query(
                `UPDATE fiches 
                 SET description = $1, resume = $2 
                 WHERE id = $3`,
                [fiche.description || null, fiche.resume || null, fiche.id]
            );
            updated++;
            
            if (updated % 10 === 0) {
                console.log(`📊 ${updated}/${fiches.length} mises à jour`);
            }
        } catch (error) {
            console.error(`❌ Erreur ${fiche.id}:`, error.message);
        }
    }
    
    console.log(`\n✅ ${updated} fiches mises à jour`);
    await pool.end();
}

updateDatabase();