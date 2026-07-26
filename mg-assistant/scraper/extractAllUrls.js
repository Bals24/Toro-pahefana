// scraper/extractAllUrls.js
// Va visiter les URLs des fiches et récupérer leur contenu

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// Lire les fiches (chemin absolu)
const fichesPath = path.join(__dirname, '..', 'data', 'fiches.json');
if (!fs.existsSync(fichesPath)) {
    console.error('❌ data/fiches.json introuvable');
    process.exit(1);
}

const fiches = JSON.parse(fs.readFileSync(fichesPath, 'utf-8'));

// Récupérer toutes les URLs uniques et filtrer les invalides
const urls = fiches
    .map(f => f.source_url)
    .filter(url => url && url.trim() !== '')
    // Filtrer les URLs invalides (qui contiennent des espaces ou du texte)
    .filter(url => {
        try {
            new URL(url);
            return true;
        } catch {
            console.log(`⚠️ URL invalide ignorée: ${url}`);
            return false;
        }
    });

const uniqueUrls = [...new Set(urls)];

console.log(`📚 ${uniqueUrls.length} URLs valides à extraire`);

// Fonction pour récupérer une page web
async function fetchUrl(url) {
    return new Promise((resolve) => {
        try {
            const client = url.startsWith('https') ? https : http;
            const timeout = setTimeout(() => {
                resolve({ url, success: false, data: null, error: 'Timeout' });
            }, 30000);
            
            client.get(url, (res) => {
                clearTimeout(timeout);
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    resolve({ url, success: res.statusCode === 200, data });
                });
            }).on('error', (err) => {
                clearTimeout(timeout);
                resolve({ url, success: false, data: null, error: err.message });
            });
        } catch (err) {
            resolve({ url, success: false, data: null, error: err.message });
        }
    });
}

// Fonction pour extraire le texte (enlever les balises HTML)
function extractText(html) {
    if (!html) return '';
    let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
    text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
    text = text.replace(/<[^>]+>/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    return text;
}

// Extraire toutes les URLs
async function extractAll() {
    console.log('============================================================');
    console.log('🚀 EXTRACTION DES URLs');
    console.log('============================================================');
    console.log('');
    
    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < uniqueUrls.length; i++) {
        const url = uniqueUrls[i];
        console.log(`🔍 [${i+1}/${uniqueUrls.length}] ${url.substring(0, 60)}...`);
        
        const result = await fetchUrl(url);
        
        if (result.success) {
            const text = extractText(result.data);
            results.push({
                url: result.url,
                content: text.substring(0, 5000) // Limite à 5000 caractères
            });
            successCount++;
            console.log(`   ✅ ${text.length} caractères`);
        } else {
            results.push({
                url: result.url,
                content: null,
                error: result.error || 'Échec'
            });
            failCount++;
            console.log(`   ❌ ${result.error || 'Échec'}`);
        }
        
        // Attendre un peu pour ne pas surcharger le serveur
        await new Promise(r => setTimeout(r, 1000));
        console.log('');
    }

    // Sauvegarder le contenu extrait
    const outputPath = path.join(__dirname, '..', 'data', 'extracted_content.json');
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    
    console.log('============================================================');
    console.log('✅ EXTRACTION TERMINÉE');
    console.log(`✅ ${successCount}/${uniqueUrls.length} URLs extraites`);
    console.log(`❌ ${failCount} URLs en échec`);
    console.log(`💾 Fichier sauvegardé : data/extracted_content.json`);
    console.log('============================================================');
}

extractAll();