// scraper/updateFiches.js
// Enrichit les fiches avec le contenu extrait des URLs

const fs = require('fs');
const path = require('path');

// Chemins absolus
const fichesPath = path.join(__dirname, '..', 'data', 'fiches.json');
const extractedPath = path.join(__dirname, '..', 'data', 'extracted_content.json');
const outputPath = path.join(__dirname, '..', 'data', 'fiches_enriched.json');

// Vérifier que les fichiers existent
if (!fs.existsSync(fichesPath)) {
    console.error('❌ data/fiches.json introuvable');
    process.exit(1);
}

if (!fs.existsSync(extractedPath)) {
    console.error('❌ data/extracted_content.json introuvable');
    console.log('💡 Exécutez d\'abord : node scraper/extractAllUrls.js');
    process.exit(1);
}

// Lire les fichiers
const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));
const extracted = JSON.parse(fs.readFileSync(extractedPath, 'utf-8'));

// Créer un map URL -> contenu
const contentMap = new Map();
extracted.forEach(item => {
    if (item.content) {
        contentMap.set(item.url, item.content);
    }
});

console.log('============================================================');
console.log('📝 ENRICHISSEMENT DES FICHES');
console.log('============================================================');
console.log(`📚 ${fiches.length} fiches à traiter`);
console.log(`📄 ${contentMap.size} contenus disponibles`);
console.log('');

// Enrichir les fiches
let updatedDesc = 0;
let updatedRes = 0;
let skipped = 0;

for (const fiche of fiches) {
    if (fiche.source_url && contentMap.has(fiche.source_url)) {
        const content = contentMap.get(fiche.source_url);
        
        if (!fiche.description || fiche.description === '') {
            fiche.description = content.substring(0, 1000);
            updatedDesc++;
        }
        
        if (!fiche.resume || fiche.resume === '') {
            fiche.resume = content.substring(0, 200);
            updatedRes++;
        }
    } else {
        skipped++;
    }
}

// Sauvegarder les fiches enrichies
fs.writeFileSync(outputPath, JSON.stringify(fiches, null, 2));

console.log('============================================================');
console.log('✅ ENRICHISSEMENT TERMINÉ');
console.log('============================================================');
console.log(`📝 ${updatedDesc} descriptions ajoutées`);
console.log(`📝 ${updatedRes} résumés ajoutés`);
console.log(`↷ ${skipped} fiches sans contenu`);
console.log(`💾 Fichier : data/fiches_enriched.json`);
console.log('============================================================');