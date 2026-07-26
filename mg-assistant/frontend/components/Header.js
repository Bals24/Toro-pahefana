// frontend/components/Header.js
import styles from '../styles/Home.module.css';

export default function Header() {
  return (
    <header className={styles.header}>
      <img src="/logo.jfif" alt="Logo" className={styles.logo} />
      <div>
        <h1>Assistant Démarches</h1>
        <p>Madagascar · Propulsé par Gemma</p>
      </div>
    </header>
  );
}