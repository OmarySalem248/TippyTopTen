import type { PublicCategory } from "../../core/api.ts";
import styles from "./CategoryTitle.module.css";

export function CategoryTitle({ category }: { category: PublicCategory }) {
  return (
    <div className={styles.wrap}>
      <h2 className={styles.title}>{category.title}</h2>
      {category.prompt && <p className={styles.prompt}>{category.prompt}</p>}
      <p className={styles.source}>
        Ranked by {category.unit}, from{" "}
        <a href={category.source.url} target="_blank" rel="noreferrer">
          {category.source.name}
        </a>{" "}
        as of {formatDate(category.source.asOf)}.
      </p>
    </div>
  );
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
