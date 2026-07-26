require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { embedText } = require('./gemmaClient');

// Configuration
const DB_URL = process.env.DATABASE_URL;

if (!DB_URL) {
  console.error('❌ DATABASE_URL manquant dans .env');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DB_URL,
  ssl: { rejectUnauthorized: false }
});

// Fonction principale de seed
async function seed() {
  try {
    console.log('📚 Début du seed...');
    
    // Lire les fiches
    const fichesPath = path.join(__dirname, '../../data/fiches.json');
    
    if (!fs.existsSync(fichesPath)) {
      console.error(`❌ Fichier introuvable : ${fichesPath}`);
      console.log('💡 Assurez-vous que data/fiches.json existe.');
      process.exit(1);
    }
    
    const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));
    
    console.log(`📚 ${fiches.length} fiches trouvées.`);
    
    let successCount = 0;
    let errorCount = 0;
    let embeddingErrors = 0;
    
    // Pour chaque fiche
    for (const fiche of fiches) {
      try {
        // Insérer dans la table fiches
        const result = await pool.query(
          `INSERT INTO fiches (
            id, titre, categorie, description, resume,
            pieces_requises, lieu, cout, delai, contact,
            documents_delivres, note, source_url, langue_source, verifie
          ) 
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) 
          ON CONFLICT (id) DO UPDATE SET
            titre = EXCLUDED.titre,
            categorie = EXCLUDED.categorie,
            description = EXCLUDED.description,
            resume = EXCLUDED.resume,
            pieces_requises = EXCLUDED.pieces_requises,
            lieu = EXCLUDED.lieu,
            cout = EXCLUDED.cout,
            delai = EXCLUDED.delai,
            contact = EXCLUDED.contact,
            documents_delivres = EXCLUDED.documents_delivres,
            note = EXCLUDED.note,
            source_url = EXCLUDED.source_url,
            langue_source = EXCLUDED.langue_source,
            verifie = EXCLUDED.verifie
          RETURNING id`,
          [
            fiche.id || `fiche_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            fiche.titre || 'Sans titre',
            fiche.categorie || 'Administratif',
            fiche.description || fiche.contenu || '',
            fiche.resume || '',
            fiche.pieces_requises || [],
            fiche.lieu || null,
            fiche.cout || null,
            fiche.delai || null,
            fiche.contact || null,
            fiche.documents_delivres || null,
            fiche.note || null,
            fiche.source_url || null,
            fiche.langue_source || 'fr',
            fiche.verifie || false
          ]
        );
        
        const ficheId = result.rows[0].id;
        
        // Générer l'embedding
        const textToEmbed = `${fiche.titre || ''}\n${fiche.resume || ''}\n${fiche.description || ''}`;
        
        try {
          const embedding = await embedText(textToEmbed);
          
          if (embedding && Array.isArray(embedding)) {
            // Insérer l'embedding
            await pool.query(
              `INSERT INTO fiche_embeddings (fiche_id, embedding) 
               VALUES ($1, $2::vector)
               ON CONFLICT (fiche_id) DO UPDATE SET embedding = EXCLUDED.embedding`,
              [ficheId, embedding]
            );
            console.log(`✅ ${fiche.titre || 'Sans titre'} [${fiche.verifie ? 'VÉRIFIÉE' : 'NON VÉRIFIÉE'}]`);
            successCount++;
          } else {
            console.log(`⚠️ Pas d'embedding pour: ${fiche.titre || 'Sans titre'}`);
            embeddingErrors++;
          }
        } catch (embedError) {
          console.log(`⚠️ Erreur embedding pour: ${fiche.titre || 'Sans titre'} - ${embedError.message}`);
          embeddingErrors++;
        }
        
      } catch (error) {
        console.error(`❌ Erreur sur "${fiche.titre || 'Sans titre'}":`, error.message);
        errorCount++;
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ SEED TERMINÉ');
    console.log('='.repeat(60));
    console.log(`📊 ${successCount} fiches avec embedding`);
    console.log(`⚠️  ${embeddingErrors} fiches sans embedding`);
    console.log(`❌ ${errorCount} erreurs`);
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error('❌ Erreur de seed:', error);
  } finally {
    await pool.end();
  }
}

// Exécution
seed();