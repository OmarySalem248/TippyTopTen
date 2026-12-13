import { scoreDay } from "../core/scoring.ts";
import { Header } from "./components/Header.tsx";
import { useGame } from "./hooks/useGame.ts";
import { CategoryEnd } from "./screens/CategoryEnd.tsx";
import { DaySummary } from "./screens/DaySummary.tsx";
import { Play } from "./screens/Play.tsx";
import styles from "./App.module.css";

/** The player's local date, like Wordle. `?date=YYYY-MM-DD` picks another day. */
function puzzleDate(): string {
  const param = new URLSearchParams(window.location.search).get("date");
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) return param;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const DATE = puzzleDate();

export function App() {
  const game = useGame(DATE);
  const { load, day, current } = game;

  if (load.status === "loading") {
    return <main className={styles.shell} aria-busy="true" />;
  }
  if (load.status === "error") {
    return (
      <main className={styles.shell}>
        <h1 className={styles.errorTitle}>TippyTopTen</h1>
        <p role="alert">{load.message}</p>
      </main>
    );
  }

  const { puzzle } = load;
  const slot = puzzle.slots.find((s) => s.category?.id === current?.categoryId);
  const category = slot?.category;

  let body;
  if (day.completed || !current || !category) {
    body = <DaySummary puzzle={puzzle} day={day} />;
  } else if (current.status === "playing") {
    body = (
      <Play
        category={category}
        state={current}
        revealed={game.revealed}
        event={game.event}
        pending={game.pending}
        onGuess={game.guess}
        onGiveUp={game.giveUp}
      />
    );
  } else {
    body = (
      <CategoryEnd
        key={category.id}
        category={category}
        state={current}
        revealed={game.revealed}
        isLast={day.currentIndex === day.categories.length - 1}
        onNext={game.next}
      />
    );
  }

  return (
    <main className={styles.shell}>
      <Header
        puzzle={puzzle}
        activeId={day.completed ? undefined : current?.categoryId}
        score={scoreDay(day)}
        strikes={
          current?.status === "playing" && !day.completed ? current.wrongGuesses.length : undefined
        }
      />
      {game.error && (
        <p className={styles.error} role="alert">
          {game.error}
        </p>
      )}
      {body}
    </main>
  );
}
