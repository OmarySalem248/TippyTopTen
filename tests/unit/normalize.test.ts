import { describe, expect, it } from "vitest";
import { normalize } from "../../src/core/normalize.ts";

describe("normalize", () => {
  it("lowercases", () => expect(normalize("TITANIC")).toBe("titanic"));
  it("strips accents", () => expect(normalize("Amélie")).toBe("amelie"));
  it("turns & into and", () => expect(normalize("Fast & Furious")).toBe("fast and furious"));
  it("drops punctuation", () => expect(normalize("Avengers: Endgame")).toBe("avengers endgame"));
  it("joins apostrophes instead of splitting", () =>
    expect(normalize("Harry Potter and the Philosopher's Stone")).toBe(
      "harry potter and the philosophers stone",
    ));
  it("treats curly apostrophes like straight ones", () =>
    expect(normalize("Schindler’s List")).toBe(normalize("Schindler's List")));
  it("collapses and trims spaces", () => expect(normalize("  Star   Wars  ")).toBe("star wars"));
  it("drops a leading the, a or an", () => {
    expect(normalize("The Lion King")).toBe("lion king");
    expect(normalize("A Quiet Place")).toBe("quiet place");
    expect(normalize("An American Tail")).toBe("american tail");
  });
  it("keeps articles that are not leading", () =>
    expect(normalize("Beauty and the Beast")).toBe("beauty and the beast"));
  it("does not strip an article that is part of a word", () =>
    expect(normalize("Avatar")).toBe("avatar"));
  it("keeps a name that is only an article", () => expect(normalize("The")).toBe("the"));
  it("keeps digits", () => expect(normalize("Frozen II")).toBe("frozen ii"));
  it("splits hyphens into spaces", () => expect(normalize("Spider-Man")).toBe("spider man"));
});
