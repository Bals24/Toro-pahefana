import { useState, useEffect } from 'react';
import ResultatCard from './ResultatCard';
import styles from '../styles/Home.module.css';

export default function ModeRecherche({ backendUrl, onBack }) {
  const [procedures, setProcedures] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    // ✅ CORRIGÉ : ajout de /api/
    fetch(`${backendUrl}/api/procedures`)
      .then((r) => r.json())
      .then((data) => setProcedures(data.data || data))
      .catch(() => setError('Impossible de charger la liste des démarches.'))
      .finally(() => setLoadingList(false));
  }, [backendUrl]);

  const grouped = procedures.reduce((acc, p) => {
    (acc[p.categorie] = acc[p.categorie] || []).push(p);
    return acc;
  }, {});

  async function handleSearch() {
    if (!selected) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // ✅ CORRIGÉ : ajout de /api/
      const res = await fetch(`${backendUrl}/api/find-procedure`, {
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

      {loadingList ? (
        <p className={styles.loadingStep}>Chargement des démarches disponibles…</p>
      ) : (
        <select value={selected} onChange={(e) => setSelected(e.target.value)} className={styles.select}>
          <option value="">— Choisir une démarche ({procedures.length} disponibles) —</option>
          {Object.entries(grouped).map(([categorie, items]) => (
            <optgroup key={categorie} label={categorie}>
              {items.map((p) => (
                <option key={p.id} value={p.titre}>
                  {p.titre}{!p.verifie ? ' (à confirmer)' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}

      <button className={styles.primaryButton} onClick={handleSearch} disabled={!selected || loading}>
        {loading ? 'Recherche en cours…' : 'Voir la démarche'}
      </button>

      {error && <p className={styles.error}>{error}</p>}
      {result && <ResultatCard result={result} />}
    </div>
  );
}