import styles from '../styles/Home.module.css';

export default function ResultatCard({ result }) {
  if (!result) return null;

  const confiance = result.niveau_confiance;
  const badgeClass =
    confiance === 'verifie' ? styles.badgeVert :
    confiance === 'non_couvert' ? styles.badgeGris : styles.badgeOrange;

  const badgeLabel =
    confiance === 'verifie' ? '✓ Information vérifiée' :
    confiance === 'non_couvert' ? 'Non couvert — à confirmer sur place' : '⚠ À confirmer';

  return (
    <div className={styles.resultCard}>
      <span className={badgeClass}>{badgeLabel}</span>

      <h3>En français simple</h3>
      <p>{result.resume}</p>

      {result.pieces_a_apporter?.length > 0 && (
        <>
          <h4>Pièces à apporter</h4>
          <ul>
            {result.pieces_a_apporter.map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        </>
      )}

      <div className={styles.metaGrid}>
        {result.lieu && <div><strong>Où :</strong> {result.lieu}</div>}
        {result.cout && <div><strong>Coût :</strong> {result.cout}</div>}
        {result.delai && <div><strong>Délai :</strong> {result.delai}</div>}
      </div>

      {result.texte_malgache && (
        <>
          <h3>Amin&apos;ny teny malagasy</h3>
          <p>{result.texte_malgache}</p>
        </>
      )}

      {result.sources?.length > 0 && (
        <p className={styles.sources}>
          Source{result.sources.length > 1 ? 's' : ''} : {result.sources.join(', ')}
        </p>
      )}
    </div>
  );
}
