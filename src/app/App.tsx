import styles from './App.module.css';

export function App() {
  return (
    <main className={styles.launch}>
      <div className={styles.content}>
        <img src="/bandwidth-mark.svg" width="40" height="40" alt="" />
        <h1>Bandwidth</h1>
        <p>A planner built around the time and energy actually left after everything fixed.</p>
        <p className={styles.quiet}>The local application foundation is ready.</p>
      </div>
    </main>
  );
}
