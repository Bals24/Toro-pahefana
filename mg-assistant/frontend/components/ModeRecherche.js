import { useState } from 'react';
import ResultatCard from './ResultatCard';
import styles from '../styles/Home.module.css';

// Liste fermée volontairement — pas de texte libre, pour éviter toute ambiguïté d'intention en démo
const DEMARCHES = [
  'Acte de naissance',
  "Carte Nationale d'Identité (CIN)",
  'Permis de conduire',
  'Passeport',
  'Casier judiciaire (Bulletin N°3)',
  'Certificat foncier',
  'Achat de terrain / mutation par vente',
  'Permis de construire',
  'Impôt foncier',
];

export default function ModeRecherche({ backendUrl, onBack }) {
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleSearch() {
    if (!selected) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`${backendUrl}/find-procedure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: selected }),
      });
      if (!res.ok) throw new Error('Erreur serveur');
      setResult(await res.json());
    } catch {
      setError('Une erreur est survenue. Réessayez.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.modeContainer}>
      <button className={styles.backButton} onClick={onBack}>← Retour</button>
      <h2>Je cherche une démarche</h2>
      <p>Choisissez ce que vous voulez obtenir.</p>

      <select value={selected} onChange={(e) => setSelected(e.target.value)} className={styles.select}>
        <option value="">— Choisir une démarche —</option>
        {DEMARCHES.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>

      <button className={styles.primaryButton} onClick={handleSearch} disabled={!selected || loading}>
        {loading ? 'Recherche en cours…' : 'Voir la démarche'}
      </button>

      {error && <p className={styles.error}>{error}</p>}
      {result && <ResultatCard result={result} />}
    </div>
  );
}
