import type { PublicCategory } from "../../core/api.ts";
import type { CategoryState } from "../../core/types.ts";
import { Board } from "../components/Board.tsx";
import { CategoryTitle } from "../components/CategoryTitle.tsx";
import { GuessForm } from "../components/GuessForm.tsx";
import type { GuessEvent, Revealed } from "../hooks/useGame.ts";

interface PlayProps {
  category: PublicCategory;
  state: CategoryState;
  revealed: Revealed;
  event: GuessEvent | null;
  pending: boolean;
  onGuess: (text: string) => void;
  onGiveUp: () => void;
}

export function Play({ category, state, revealed, event, pending, onGuess, onGiveUp }: PlayProps) {
  return (
    <>
      <CategoryTitle category={category} />
      <Board
        slots={category.slots}
        found={state.found}
        answers={revealed[category.id] ?? {}}
        flipRank={event?.outcome === "hit" ? event.rank : undefined}
      />
      <GuessForm onGuess={onGuess} onGiveUp={onGiveUp} pending={pending} event={event} />
    </>
  );
}
