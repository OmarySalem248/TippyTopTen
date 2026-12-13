import type { PuzzleResponse } from "../../core/api.ts";
import { scoreCategory, scoreDay } from "../../core/scoring.ts";
import { shareRow } from "../../core/share.ts";
import type { DayState } from "../../core/types.ts";
import styles from "./Screens.module.css";

interface DaySummaryProps {
  puzzle: PuzzleResponse;
  day: DayState;
}

export function DaySummary({ puzzle, day }: DaySummaryProps) {
  const byId = new Map(day.categories.map((c) => [c.categoryId, c]));

  return (
    <section className={styles.summary} aria-labelledby="summary-title">
      <h2 id="summary-title" className={styles.summaryTitle}>
        {scoreDay(day)} points today
      </h2>
      <ol className={styles.rounds}>
        {puzzle.slots.map(({ theme, label, category }) => {
          const state = category && byId.get(category.id);
          return (
            <li key={theme} className={styles.round} data-soon={state ? undefined : ""}>
              <span className={styles.roundLabel}>{label}</span>
              {category && state ? (
                <>
                  <span className={styles.roundTitle}>{category.title}</span>
                  <span className={styles.roundGrid} aria-label={gridLabel(state.sequence)}>
                    {shareRow(state)}
                  </span>
                  <span className={styles.roundScore}>{scoreCategory(state.found)} pts</span>
                </>
              ) : (
                <span className={styles.roundTitle}>Coming soon</span>
              )}
            </li>
          );
        })}
      </ol>
      <p className={styles.comeBack}>A new puzzle arrives at midnight, your time.</p>
    </section>
  );
}

function gridLabel(sequence: (number | null)[]) {
  const hits = sequence.filter((r) => r !== null).length;
  return `${hits} found, ${sequence.length - hits} strikes`;
}
