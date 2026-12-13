import { useEffect, useRef, useState } from "react";
import type { GuessEvent } from "../hooks/useGame.ts";
import styles from "./GuessForm.module.css";

interface GuessFormProps {
  onGuess: (text: string) => void;
  onGiveUp: () => void;
  pending: boolean;
  event: GuessEvent | null;
}

const MESSAGES: Partial<Record<GuessEvent["outcome"], (e: GuessEvent) => string>> = {
  hit: (e) => `#${e.rank} ${e.name}`,
  duplicate: (e) => `Already found: ${e.name ?? e.guess}`,
  repeat: (e) => `Already guessed “${e.guess}”. No strike.`,
  invalid: () => "Type at least two letters.",
  strike: (e) => `“${e.guess}” isn't on the list.`,
};

export function GuessForm({ onGuess, onGiveUp, pending, event }: GuessFormProps) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // Shake the box on a strike, without remounting it (which would drop focus).
  useEffect(() => {
    const el = input.current;
    if (event?.outcome !== "strike" || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [0, -7, 7, -7, 7, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 360, easing: "ease-in-out" },
    );
  }, [event]);

  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (pending) return;
    const value = text.trim();
    setText("");
    input.current?.focus();
    if (value) onGuess(value);
  };

  const message = event && MESSAGES[event.outcome]?.(event);

  return (
    <div className={styles.dock}>
      <p className={styles.message} data-outcome={event?.outcome} role="status" aria-live="polite">
        {message ?? ""}
      </p>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="guess" className="visually-hidden">
          Your guess
        </label>
        <input
          id="guess"
          ref={input}
          className={styles.input}
          data-outcome={event?.outcome}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Name one…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={100}
          autoFocus
        />
        <button className={styles.submit} type="submit" disabled={pending}>
          Guess
        </button>
      </form>
      <button className={styles.giveUp} type="button" onClick={onGiveUp}>
        Give up and reveal the list
      </button>
    </div>
  );
}
