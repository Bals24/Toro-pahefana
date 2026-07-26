// frontend/components/ResultatCard.js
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
    if (result.niveau_confiance === 'verifie') return '✅ Vérifié';
    if (result.niveau_confiance === 'non_couvert') return '❌ Non couvert';
    return '⚠️ À confirmer';
  };

  return (
    <div className={styles.resultCard}>
      <div className={`${styles.badge} ${getBadgeClass()}`}>
        {getBadgeText()}
      </div>

      <p>{cleanText(result.resume)}</p>

      {result.pieces_a_apporter && result.pieces_a_apporter.length > 0 && (
        <>
          <h4>📄 Pièces à apporter</h4>
          <ul>
            {result.pieces_a_apporter.map((piece, index) => (
              <li key={index}>{piece}</li>
            ))}
          </ul>
        </>
      )}

      <div className={styles.details}>
        {result.lieu && (
          <>
            <strong>📍 Lieu</strong>
            <span>{result.lieu}</span>
          </>
        )}
        {result.cout && (
          <>
            <strong>💰 Coût</strong>
            <span>{result.cout}</span>
          </>
        )}
        {result.delai && (
          <>
            <strong>⏱️ Délai</strong>
            <span>{result.delai}</span>
          </>
        )}
      </div>

      {result.texte_malgache && result.texte_malgache !== 'Non spécifié' && (
        <div className={styles.malgache}>
          <strong>🇲🇬 Malagasy</strong>
          <p>{result.texte_malgache}</p>
        </div>
      )}

      {result.sources && result.sources.length > 0 && (
        <div className={styles.sources}>
          <strong>📎 Sources</strong>
          {result.sources.map((source, index) => {
            const url = typeof source === 'string' ? source : source.url;
            const titre = typeof source === 'string' ? 'Source' : source.titre;
            return (
              <a key={index} href={url} target="_blank" rel="noopener noreferrer">
                {titre || 'Source'} ↗
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}