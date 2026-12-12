import { expect, test } from "@playwright/test";

test("home page loads without console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "TippyTopTen" })).toBeVisible();
  expect(errors).toEqual([]);
});
