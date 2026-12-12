import styles from "./App.module.css";

export function App() {
  return (
    <main className={styles.shell}>
      <h1 className={styles.title}>TippyTopTen</h1>
      <p className={styles.tagline}>Daily top-20 trivia. Coming soon.</p>
    </main>
  );
}
