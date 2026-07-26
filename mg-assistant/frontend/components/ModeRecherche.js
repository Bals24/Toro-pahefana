import { useState, useEffect } from 'react';
import ResultatCard from './ResultatCard';
import styles from '../styles/Home.module.css';

export default function ModeRecherche({ backendUrl, onBack }) {
  const [procedures, setProcedures] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${backendUrl}/api/procedures`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setProcedures(data.data || []);
        } else {
          setError('Erreur chargement des démarches');
        }
      })
      .catch(() => setError('Impossible de contacter le serveur.'))
      .finally(() => setLoadingList(false));
  }, [backendUrl]);

  const filteredProcedures = procedures.filter((p) => {
    const text = (p.type_dossier || p.titre || '').toLowerCase();
    const cat = (p.categorie || '').toLowerCase();
    return text.includes(searchTerm.toLowerCase()) || cat.includes(searchTerm.toLowerCase());
  });

  const grouped = filteredProcedures.reduce((acc, p) => {
    const cat = p.categorie || 'Autres';
    (acc[cat] = acc[cat] || []).push(p);
    return acc;
  }, {});

  async function handleSearch() {
    if (!selected) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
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
      <button className={styles.backButton} onClick={onBack}>← Retour aux choix</button>
      <h2>Je cherche une démarche</h2>
      <p className={styles.sub}>Sélectionnez ou recherchez la procédure administrative que vous souhaitez effectuer.</p>

      <input
        type="text"
        placeholder="Rechercher (ex: passeport, naissance, entreprise...)"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className={styles.searchInput}
      />

      {loadingList ? (
        <p className={styles.loadingStep}>Chargement des démarches disponibles…</p>
      ) : (
        <>
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className={styles.select}
          >
            <option value="" disabled>Sélectionnez une démarche...</option>
            {Object.entries(grouped).map(([categorie, items]) => (
              <optgroup key={categorie} label={categorie}>
                {items.map((p) => (
                  <option key={p.id} value={p.type_dossier || p.titre}>
                    {p.type_dossier || p.titre} {!p.verifie ? '(à confirmer)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <button
            className={styles.primaryButton}
            onClick={handleSearch}
            disabled={!selected || loading}
          >
            {loading ? 'Recherche en cours…' : 'Voir les détails de la démarche'}
          </button>
        </>
      )}

      {error && <p className={styles.error}>{error}</p>}
      {result && <ResultatCard result={result} />}
    </div>
  );
}