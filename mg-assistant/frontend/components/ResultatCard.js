import styles from '../styles/Home.module.css';

export default function ResultatCard({ result }) {
  if (!result) return null;

  const cleanText = (text) => {
    if (!text) return '';
    return text.replace(/Torolalana.*?Accueil/i, '').trim();
  };

  const getBadgeClass = () => {
    if (result.niveau_confiance === 'verifie') return styles.verified;
    if (result.niveau_confiance === 'non_couvert') return styles.notCovered;
    return styles.unverified;
  };

  const getBadgeText = () => {
    if (result.niveau_confiance === 'verifie') return 'Vérifié';
    if (result.niveau_confiance === 'non_couvert') return 'Non couvert';
    return 'À confirmer';
  };

  return (
    <div className={styles.resultCard}>
      <div className={styles.resultHeader}>
        <div className={`${styles.badge} ${getBadgeClass()}`}>
          {getBadgeText()}
        </div>
        <h3>{result.titre || result.type_dossier || 'Démarche'}</h3>
      </div>

      <p>{cleanText(result.resume)}</p>

      <div className={styles.resultBody}>
        {result.pieces_a_apporter && result.pieces_a_apporter.length > 0 && (
          <>
            <h4>Pièces à apporter</h4>
            <ul>
              {result.pieces_a_apporter.map((piece, index) => (
                <li key={index}>{piece}</li>
              ))}
            </ul>
          </>
        )}

        <div className={styles.details}>
          {result.lieu && (
            <div>
              <strong>Lieu</strong>
              <span>{result.lieu}</span>
            </div>
          )}
          {result.cout && (
            <div>
              <strong>Coût</strong>
              <span>{result.cout}</span>
            </div>
          )}
          {result.delai && (
            <div>
              <strong>Délai</strong>
              <span>{result.delai}</span>
            </div>
          )}
        </div>

        {result.texte_malgache && result.texte_malgache !== 'Non spécifié' && (
          <div className={styles.malgache}>
            <strong>Traduction Malagasy</strong>
            <p>{result.texte_malgache}</p>
          </div>
        )}
      </div>

      {result.sources && result.sources.length > 0 && (
        <div className={styles.sources}>
          <strong>Sources officielles</strong>
          {result.sources.map((source, index) => {
            const url = typeof source === 'string' ? source : source.url;
            const titre = typeof source === 'string' ? 'Source' : source.titre;
            return (
              <a key={index} href={url} target="_blank" rel="noopener noreferrer">
                {titre || 'Lien officiel'} ↗
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}