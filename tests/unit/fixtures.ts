import type { MatchableAnswer } from "../../src/core/match.ts";

// Names and aliases chosen to exercise matching. Values don't matter to these tests.
// "Avengers 2" and "Avengers 4" are deliberately one edit apart to test the ambiguity guard.
export const FILMS: MatchableAnswer[] = [
  { rank: 1, name: "Avatar", aliases: [] },
  { rank: 2, name: "Avengers: Endgame", aliases: ["Endgame", "Avengers 4"] },
  { rank: 3, name: "Ne Zha 2", aliases: [] },
  { rank: 4, name: "Avatar: The Way of Water", aliases: ["Avatar 2"] },
  { rank: 5, name: "Star Wars: The Force Awakens", aliases: ["Force Awakens"] },
  { rank: 6, name: "Avengers: Infinity War", aliases: ["Infinity War"] },
  { rank: 7, name: "Spider-Man: No Way Home", aliases: ["No Way Home"] },
  { rank: 8, name: "Titanic", aliases: [] },
  { rank: 9, name: "Inside Out 2", aliases: [] },
  { rank: 10, name: "Jurassic World", aliases: ["JW"] },
  { rank: 11, name: "The Lion King", aliases: [] },
  { rank: 12, name: "The Avengers", aliases: [] },
  { rank: 13, name: "Furious 7", aliases: ["Fast & Furious 7"] },
  { rank: 14, name: "Frozen II", aliases: ["Frozen 2"] },
  { rank: 15, name: "Top Gun: Maverick", aliases: [] },
  { rank: 16, name: "Avengers: Age of Ultron", aliases: ["Age of Ultron", "Avengers 2"] },
  { rank: 17, name: "Black Panther", aliases: [] },
  { rank: 18, name: "The Super Mario Bros. Movie", aliases: ["Mario Movie"] },
  { rank: 19, name: "Barbie", aliases: [] },
  { rank: 20, name: "Amélie", aliases: [] },
];
