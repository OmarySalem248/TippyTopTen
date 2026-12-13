import { expect, test, type Page } from "@playwright/test";
import { DATE } from "../fixtures/fixtureDay.ts";

// Plays the whole fixture day: hits, a duplicate, three strikes, the next category,
// and the day summary, with no console errors.

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function guess(page: Page, text: string) {
  const input = page.getByLabel("Your guess");
  await expect(page.getByRole("button", { name: "Guess", exact: true })).toBeEnabled();
  await input.fill(text);
  await input.press("Enter");
}

// The first load can wait on a cold edge function.
const FIRST_LOAD = { timeout: 30_000 };

test("plays a full day", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(`/?date=${DATE}`);

  await expect(
    page.getByRole("heading", { name: "Sample: films by made-up popularity" }),
  ).toBeVisible(FIRST_LOAD);
  const status = page.getByRole("status").first();
  const score = page.getByLabel(/^Score:/);
  const strikes = page.getByLabel(/strikes$/);

  // Hits: exact, alias, and a typo.
  await guess(page, "Avatar");
  await expect(page.getByRole("listitem", { name: /Rank 1: Avatar/ })).toBeVisible();
  // Cleared and still focused, so the player keeps typing without tapping.
  await expect(page.getByLabel("Your guess")).toHaveValue("");
  await expect(page.getByLabel("Your guess")).toBeFocused();
  await guess(page, "endgame");
  await expect(page.getByRole("listitem", { name: /Rank 2: Avengers: Endgame/ })).toBeVisible();
  await guess(page, "Titanc");
  await expect(page.getByRole("listitem", { name: /Rank 8: Titanic/ })).toBeVisible();
  await expect(score).toHaveText(/^60/); // 30 + 25 + 5

  // A duplicate costs nothing.
  await guess(page, "titanic");
  await expect(status).toHaveText(/Already found/);
  await expect(strikes).toHaveAttribute("aria-label", "0 of 3 strikes");

  // Three strikes end the category; repeating a wrong guess is free.
  await guess(page, "Casablanca");
  await expect(strikes).toHaveAttribute("aria-label", "1 of 3 strikes");
  await guess(page, "casablanca");
  await expect(status).toHaveText(/Already guessed/);
  await expect(strikes).toHaveAttribute("aria-label", "1 of 3 strikes");
  await guess(page, "Vertigo");
  await guess(page, "Psycho");

  // Category end: everything revealed, missed ones included.
  await expect(page.getByText("You found 3 of 20 for 60 points.")).toBeVisible();
  await expect(
    page.getByRole("listitem", { name: /Rank 20: Amélie, 980 u, missed/ }),
  ).toBeVisible();

  // Next category: give up straight away.
  await page.getByRole("button", { name: "Next category" }).click();
  await expect(page.getByRole("heading", { name: "Sample: cities by made-up size" })).toBeVisible();
  await guess(page, "Sample city AA");
  await page.getByRole("button", { name: /Give up/ }).click();
  await expect(page.getByText("You found 1 of 20 for 30 points.")).toBeVisible();

  // Day summary: both rounds scored, the empty slot marked coming soon.
  await page.getByRole("button", { name: "See today's results" }).click();
  await expect(page.getByRole("heading", { name: "90 points today" })).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test("fits a 360 px wide screen without sideways scrolling", async ({ page }) => {
  const fontHosts: string[] = [];
  page.on("request", (r) => r.resourceType() === "font" && fontHosts.push(new URL(r.url()).host));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/?date=${DATE}`);
  await expect(page.getByLabel("Your guess")).toBeVisible(FIRST_LOAD);
  // Fonts are self-hosted: none come from another site.
  await page.evaluate(() => document.fonts.ready);
  expect(fontHosts.length).toBeGreaterThan(0);
  expect(new Set(fontHosts)).toEqual(new Set([new URL(page.url()).host]));
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
