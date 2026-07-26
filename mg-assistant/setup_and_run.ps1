# ============================================================
# SCRIPT MAÎTRE - HACKATHON MG-ASSISTANT
# Crée tous les fichiers et exécute les étapes dans l'ordre
# ============================================================

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "🚀  SCRIPT MAÎTRE - HACKATHON MG-ASSISTANT" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# ============================================================
# ÉTAPE 0 : VÉRIFICATION DES FICHIERS EXISTANTS
# ============================================================
Write-Host "📋 ÉTAPE 0 : Vérification des fichiers existants..." -ForegroundColor Green

if (!(Test-Path "data/fiches.json")) {
    Write-Host "❌ data/fiches.json introuvable !" -ForegroundColor Red
    Write-Host "💡 Assurez-vous d'être à la racine du projet" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ data/fiches.json trouvé" -ForegroundColor Green

# ============================================================
# ÉTAPE 1 : CRÉATION DU DOSSIER scraper SI NÉCESSAIRE
# ============================================================
Write-Host ""
Write-Host "📁 ÉTAPE 1 : Création des dossiers..." -ForegroundColor Green

if (!(Test-Path "scraper")) {
    New-Item -ItemType Directory -Path "scraper" -Force | Out-Null
    Write-Host "✅ Dossier scraper créé" -ForegroundColor Green
}

# ============================================================
# ÉTAPE 2 : CRÉATION DU FICHIER analyzeUrls.js
# ============================================================
Write-Host ""
Write-Host "📝 ÉTAPE 2 : Création de analyzeUrls.js..." -ForegroundColor Green

$analyzeUrls = @"
// scraper/analyzeUrls.js
const fs = require('fs');
const path = require('path');

const fichesPath = path.join(__dirname, '..', 'data', 'fiches.json');

if (!fs.existsSync(fichesPath)) {
    console.error('❌ data/fiches.json introuvable');
    process.exit(1);
}

const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));

const urls = fiches
    .map(f => f.source_url)
    .filter(url => url && url.trim() !== '');

const uniqueUrls = [...new Set(urls)];

console.log('');
console.log('='.repeat(60));
console.log('📊 ANALYSE DES URLs');
console.log('='.repeat(60));
console.log(`📚 ${fiches.length} fiches trouvées`);
console.log(`🔗 ${uniqueUrls.length} URLs uniques trouvées`);
console.log('');

// Afficher les URLs
uniqueUrls.forEach((url, i) => {
    console.log(`  ${i+1}. ${url}`);
});

// Sauvegarder la liste
const outputPath = path.join(__dirname, '..', 'data', 'urls_to_scrape.json');
fs.writeFileSync(outputPath, JSON.stringify(uniqueUrls, null, 2));
console.log('');
console.log(`✅ Liste sauvegardée : data/urls_to_scrape.json`);
console.log('='.repeat(60));
"@

$analyzeUrls | Out-File -FilePath "scraper/analyzeUrls.js" -Encoding UTF8
Write-Host "✅ scraper/analyzeUrls.js créé" -ForegroundColor Green

# ============================================================
# ÉTAPE 3 : CRÉATION DU FICHIER extractAllUrls.js
# ============================================================
Write-Host ""
Write-Host "📝 ÉTAPE 3 : Création de extractAllUrls.js..." -ForegroundColor Green

$extractAllUrls = @"
// scraper/extractAllUrls.js
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const urlsPath = path.join(__dirname, '..', 'data', 'urls_to_scrape.json');

if (!fs.existsSync(urlsPath)) {
    console.error('❌ data/urls_to_scrape.json introuvable');
    console.log('💡 Exécutez d\'abord : node scraper/analyzeUrls.js');
    process.exit(1);
}

const urls = JSON.parse(fs.readFileSync(urlsPath, 'utf-8'));
const MAX_CONCURRENT = 3;
const DELAY_BETWEEN_REQUESTS = 2000;

async function fetchUrl(url) {
    return new Promise((resolve) => {
        const client = url.startsWith('https') ? https : http;
        const timeout = setTimeout(() => {
            resolve({ url, status: 0, data: null, success: false, error: 'Timeout (30s)' });
        }, 30000);
        
        client.get(url, (res) => {
            clearTimeout(timeout);
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ url, status: res.statusCode, data, success: res.statusCode === 200 });
            });
        }).on('error', (err) => {
            clearTimeout(timeout);
            resolve({ url, status: 0, data: null, success: false, error: err.message });
        });
    });
}

function extractText(html) {
    if (!html) return '';
    let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
    text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
    text = text.replace(/<[^>]+>/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    return text;
}

async function extractAll() {
    console.log('');
    console.log('='.repeat(60));
    console.log('🚀 EXTRACTION DES URLs');
    console.log('='.repeat(60));
    console.log(`📋 ${urls.length} URLs à extraire`);
    console.log(`⚡ ${MAX_CONCURRENT} requêtes en parallèle`);
    console.log(`⏳ ${DELAY_BETWEEN_REQUESTS}ms entre chaque lot`);
    console.log('');
    
    const results = [];
    let successCount = 0;
    let failCount = 0;
    
    for (let i = 0; i < urls.length; i += MAX_CONCURRENT) {
        const batch = urls.slice(i, i + MAX_CONCURRENT);
        console.log(`📦 Lot ${Math.floor(i/MAX_CONCURRENT) + 1}/${Math.ceil(urls.length/MAX_CONCURRENT)}`);
        
        const promises = batch.map(url => fetchUrl(url));
        const batchResults = await Promise.all(promises);
        
        for (const result of batchResults) {
            if (result.success) {
                const text = extractText(result.data);
                results.push({
                    url: result.url,
                    status: result.status,
                    content: text.substring(0, 5000),
                    length: text.length
                });
                successCount++;
                console.log(`  ✅ ${result.url.substring(0, 60)}... (${text.length} caractères)`);
            } else {
                results.push({
                    url: result.url,
                    status: result.status,
                    content: null,
                    error: result.error || 'Échec'
                });
                failCount++;
                console.log(`  ❌ ${result.url.substring(0, 60)}... - ${result.error || 'Échec'}`);
            }
        }
        
        if (i + MAX_CONCURRENT < urls.length) {
            console.log(`⏳ Attente de ${DELAY_BETWEEN_REQUESTS}ms...`);
            await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_REQUESTS));
        }
        console.log('');
    }
    
    const outputPath = path.join(__dirname, '..', 'data', 'extracted_content.json');
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    
    console.log('='.repeat(60));
    console.log('✅ EXTRACTION TERMINÉE');
    console.log('='.repeat(60));
    console.log(`✅ ${successCount} URLs récupérées`);
    console.log(`❌ ${failCount} URLs en échec`);
    console.log(`💾 Fichier : data/extracted_content.json`);
    console.log('='.repeat(60));
}

extractAll();
"@

$extractAllUrls | Out-File -FilePath "scraper/extractAllUrls.js" -Encoding UTF8
Write-Host "✅ scraper/extractAllUrls.js créé" -ForegroundColor Green

# ============================================================
# ÉTAPE 4 : CRÉATION DU FICHIER updateFichesFromExtracted.js
# ============================================================
Write-Host ""
Write-Host "📝 ÉTAPE 4 : Création de updateFichesFromExtracted.js..." -ForegroundColor Green

$updateFiches = @"
// scraper/updateFichesFromExtracted.js
const fs = require('fs');
const path = require('path');

const fichesPath = path.join(__dirname, '..', 'data', 'fiches.json');
const extractedPath = path.join(__dirname, '..', 'data', 'extracted_content.json');

if (!fs.existsSync(fichesPath)) {
    console.error('❌ data/fiches.json introuvable');
    process.exit(1);
}

if (!fs.existsSync(extractedPath)) {
    console.error('❌ data/extracted_content.json introuvable');
    console.log('💡 Exécutez d\'abord : node scraper/extractAllUrls.js');
    process.exit(1);
}

const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));
const extracted = JSON.parse(fs.readFileSync(extractedPath, 'utf-8'));

const contentMap = new Map();
extracted.forEach(item => {
    if (item.success && item.content) {
        contentMap.set(item.url, item.content);
    }
});

console.log('');
console.log('='.repeat(60));
console.log('📝 ENRICHISSEMENT DES FICHES');
console.log('='.repeat(60));
console.log(`📚 ${fiches.length} fiches à traiter`);
console.log(`📄 ${contentMap.size} contenus disponibles`);
console.log('');

let updatedDescription = 0;
let updatedResume = 0;
let skipped = 0;

for (const fiche of fiches) {
    if (fiche.source_url && contentMap.has(fiche.source_url)) {
        const content = contentMap.get(fiche.source_url);
        
        if (!fiche.description || fiche.description === '' || fiche.description === null) {
            fiche.description = content.substring(0, 1000);
            updatedDescription++;
        }
        
        if (!fiche.resume || fiche.resume === '' || fiche.resume === null) {
            fiche.resume = content.substring(0, 200);
            updatedResume++;
        }
    } else {
        skipped++;
    }
}

const outputPath = path.join(__dirname, '..', 'data', 'fiches_enriched.json');
fs.writeFileSync(outputPath, JSON.stringify(fiches, null, 2));

console.log('='.repeat(60));
console.log('✅ ENRICHISSEMENT TERMINÉ');
console.log('='.repeat(60));
console.log(`📝 ${updatedDescription} descriptions ajoutées`);
console.log(`📝 ${updatedResume} résumés ajoutés`);
console.log(`↷ ${skipped} fiches sans contenu`);
console.log(`💾 Fichier : data/fiches_enriched.json`);
console.log('='.repeat(60));
"@

$updateFiches | Out-File -FilePath "scraper/updateFichesFromExtracted.js" -Encoding UTF8
Write-Host "✅ scraper/updateFichesFromExtracted.js créé" -ForegroundColor Green

# ============================================================
# ÉTAPE 5 : CRÉATION DU FICHIER backend/src/updateFromEnriched.js
# ============================================================
Write-Host ""
Write-Host "📝 ÉTAPE 5 : Création de updateFromEnriched.js..." -ForegroundColor Green

$updateFromEnriched = @"
// backend/src/updateFromEnriched.js
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const fichesPath = path.join(__dirname, '..', '..', 'data', 'fiches_enriched.json');

if (!fs.existsSync(fichesPath)) {
    console.error('❌ data/fiches_enriched.json introuvable');
    console.log('💡 Exécutez d\'abord : node scraper/updateFichesFromExtracted.js');
    process.exit(1);
}

const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));

async function updateDatabase() {
    console.log('');
    console.log('='.repeat(60));
    console.log('🔄 MISE À JOUR DE SUPABASE');
    console.log('='.repeat(60));
    console.log(`📚 ${fiches.length} fiches à traiter`);
    console.log('');
    
    let updated = 0;
    let errors = 0;
    
    for (const fiche of fiches) {
        try {
            const result = await pool.query(
                `UPDATE fiches 
                 SET 
                   description = COALESCE($1, description),
                   resume = COALESCE($2, resume)
                 WHERE id = $3
                 RETURNING id, titre`,
                [
                    fiche.description || null,
                    fiche.resume || null,
                    fiche.id
                ]
            );
            
            if (result.rows.length > 0) {
                updated++;
                if (updated % 10 === 0) {
                    console.log(`📊 ${updated}/${fiches.length} fiches mises à jour`);
                }
            }
        } catch (error) {
            errors++;
            console.error(`❌ Erreur sur ${fiche.id}:`, error.message);
        }
    }
    
    console.log('');
    console.log('='.repeat(60));
    console.log('✅ MISE À JOUR TERMINÉE');
    console.log('='.repeat(60));
    console.log(`✅ ${updated} fiches mises à jour`);
    console.log(`❌ ${errors} erreurs`);
    console.log('='.repeat(60));
    
    await pool.end();
}

updateDatabase();
"@

$updateFromEnriched | Out-File -FilePath "backend/src/updateFromEnriched.js" -Encoding UTF8
Write-Host "✅ backend/src/updateFromEnriched.js créé" -ForegroundColor Green

# ============================================================
# ÉTAPE 6 : EXÉCUTION DES SCRIPTS
# ============================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "🚀  EXÉCUTION DES SCRIPTS" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# Étape 6.1 : Analyse des URLs
Write-Host "📊 ÉTAPE 6.1 : Analyse des URLs..." -ForegroundColor Green
cd scraper
node analyzeUrls.js
cd ..

# Étape 6.2 : Extraction des URLs
Write-Host ""
Write-Host "📥 ÉTAPE 6.2 : Extraction des URLs..." -ForegroundColor Green
Write-Host "⚠️  Cette étape peut prendre 5-10 minutes selon les URLs" -ForegroundColor Yellow
cd scraper
node extractAllUrls.js
cd ..

# Étape 6.3 : Enrichissement des fiches
Write-Host ""
Write-Host "📝 ÉTAPE 6.3 : Enrichissement des fiches..." -ForegroundColor Green
cd scraper
node updateFichesFromExtracted.js
cd ..

# Étape 6.4 : Mise à jour de Supabase
Write-Host ""
Write-Host "🔄 ÉTAPE 6.4 : Mise à jour de Supabase..." -ForegroundColor Green
cd backend
node src/updateFromEnriched.js
cd ..

# ============================================================
# FIN
# ============================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "🎉  TOUT EST TERMINÉ !" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📊 Résumé :"
Write-Host "   ✅ scripts créés dans scraper/"
Write-Host "   ✅ scripts créés dans backend/src/"
Write-Host "   ✅ URLs analysées"
Write-Host "   ✅ Contenus extraits"
Write-Host "   ✅ Fiches enrichies"
Write-Host "   ✅ Base de données mise à jour"
Write-Host ""
Write-Host "🚀 Prochaine étape :"
Write-Host "   cd backend"
Write-Host "   npm start"
Write-Host ""
Write-Host "🧪 Tester :"
Write-Host "   curl -X POST http://localhost:3001/api/find-procedure -H 'Content-Type: application/json' -d '{\"query\":\"acte de mariage\"}'"
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan