import { SCORING } from "../../config/scoring.ts";
import type { PuzzleResponse } from "../../core/api.ts";
import styles from "./Header.module.css";

interface HeaderProps {
  puzzle: PuzzleResponse;
  activeId?: string;
  score: number;
  strikes?: number;
}

/** Puzzle number, running score, the day's three theme slots, and strikes. */
export function Header({ puzzle, activeId, score, strikes }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <h1 className={styles.logo}>
          TippyTopTen <span className={styles.number}>#{puzzle.number}</span>
        </h1>
        <p className={styles.score} aria-label={`Score: ${score} points`}>
          {score}
          <span className={styles.pts}>pts</span>
        </p>
      </div>
      <div className={styles.row}>
        <ol className={styles.slots} aria-label="Today's categories">
          {puzzle.slots.map((s) => (
            <li
              key={s.theme}
              className={styles.slot}
              data-state={!s.category ? "soon" : s.category.id === activeId ? "active" : undefined}
              title={s.category ? undefined : "Coming soon"}
            >
              {s.label}
              {!s.category && <span className="visually-hidden"> (coming soon)</span>}
            </li>
          ))}
        </ol>
        {strikes !== undefined && (
          <p className={styles.strikes} aria-label={`${strikes} of ${SCORING.maxStrikes} strikes`}>
            {Array.from({ length: SCORING.maxStrikes }, (_, i) => (
              <span key={i} className={styles.strike} data-used={i < strikes ? "" : undefined} />
            ))}
          </p>
        )}
      </div>
    </header>
  );
}
