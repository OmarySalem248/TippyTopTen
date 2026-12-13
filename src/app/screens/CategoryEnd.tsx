import type { PublicCategory } from "../../core/api.ts";
import { scoreCategory } from "../../core/scoring.ts";
import type { CategoryState } from "../../core/types.ts";
import { Board } from "../components/Board.tsx";
import { CategoryTitle } from "../components/CategoryTitle.tsx";
import type { Revealed } from "../hooks/useGame.ts";
import styles from "./Screens.module.css";

interface CategoryEndProps {
  category: PublicCategory;
  state: CategoryState;
  revealed: Revealed;
  isLast: boolean;
  onNext: () => void;
}

export function CategoryEnd({ category, state, revealed, isLast, onNext }: CategoryEndProps) {
  const found = state.found.length;
  const score = scoreCategory(state.found);
  const summary =
    state.status === "won"
      ? `You found all ${category.slots}. ${score} points.`
      : `You found ${found} of ${category.slots} for ${score} points.`;

  return (
    <>
      <CategoryTitle category={category} />
      <p className={styles.verdict} role="status">
        {summary}
      </p>
      <Board
        slots={category.slots}
        found={state.found}
        answers={revealed[category.id] ?? {}}
        final
      />
      <div className={styles.actions}>
        <button className={styles.primary} type="button" onClick={onNext} autoFocus>
          {isLast ? "See today's results" : "Next category"}
        </button>
      </div>
    </>
  );
}
