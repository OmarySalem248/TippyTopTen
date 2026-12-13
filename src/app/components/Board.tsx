import type { CSSProperties } from "react";
import { tierOf, type Tier } from "../../config/scoring.ts";
import type { RevealedAnswer } from "../../core/api.ts";
import { pointsForRank } from "../../core/scoring.ts";
import styles from "./Board.module.css";

interface BoardProps {
  slots: number;
  found: readonly number[];
  answers: Record<number, RevealedAnswer>;
  /** Rank to flip into view (the latest hit). */
  flipRank?: number;
  /** Round over: show every answer, dim the missed ones, and draw value bars. */
  final?: boolean;
}

const TIER_LABEL: Record<Tier, string> = {
  top: "Top 5",
  mid: "Ranks 6 to 10",
  low: "Ranks 11 to 20",
};

export function Board({ slots, found, answers, flipRank, final = false }: BoardProps) {
  const ranks = Array.from({ length: slots }, (_, i) => i + 1);
  const maxValue = Math.max(1, ...Object.values(answers).map((a) => a.value));
  const groups = (["top", "mid", "low"] as const).map((tier) => ({
    tier,
    ranks: ranks.filter((r) => tierOf(r) === tier),
  }));

  return (
    <div className={styles.board}>
      {groups.map(({ tier, ranks }) => (
        <section key={tier} className={styles.group} data-tier={tier} aria-label={TIER_LABEL[tier]}>
          <ol className={styles.tiles}>
            {ranks.map((rank) => {
              const answer = answers[rank];
              const isFound = found.includes(rank);
              const show = answer && (isFound || final);
              const state = isFound ? "found" : final ? "missed" : "hidden";
              const style = {
                "--bar": final && answer ? answer.value / maxValue : 0,
                "--delay": `${(rank - 1) * 45}ms`,
              } as CSSProperties;
              return (
                <li
                  key={rank}
                  className={styles.tile}
                  data-state={state}
                  data-flip={rank === flipRank ? "" : undefined}
                  data-final={final ? "" : undefined}
                  style={style}
                  aria-label={
                    show
                      ? `Rank ${rank}: ${answer.name}, ${answer.display ?? answer.value}${isFound ? "" : ", missed"}`
                      : `Rank ${rank}: hidden, worth ${pointsForRank(rank)} points`
                  }
                >
                  <span className={styles.rank} aria-hidden="true">
                    {rank}
                  </span>
                  {show ? (
                    <span className={styles.answer} aria-hidden="true">
                      <span className={styles.name}>{answer.name}</span>
                      <span className={styles.value}>{answer.display ?? answer.value}</span>
                    </span>
                  ) : (
                    <span className={styles.points} aria-hidden="true">
                      {pointsForRank(rank)} pts
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
