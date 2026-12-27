import { statSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// What the unit tests cannot see: that the built page starts in a browser under the production CSP, that every view opens,
// fits the screen and has no accessibility errors axe can find, and that a change on the page reaches the database.

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text())); // CSP violations land here too
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dagens udfordringer" })).toBeVisible();
});
test.afterEach(() => expect(problems).toEqual([]));

const open = (page: Page, tab: string) => page.getByRole("navigation", { name: "Hovednavigation" }).getByRole("button", { name: tab }).click();

async function expectGoodView(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(" | ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "pixels wider than the screen").toBeLessThanOrEqual(0);
}

test("Nu", async ({ page }) => expectGoodView(page));

test("Plan: the week and its table", async ({ page }) => {
  await open(page, "Plan");
  await expect(page.getByRole("region", { name: /^Planlagte løb/ })).toContainText("Tempo");
  await page.getByText("Vis som tabel").click();
  await expectGoodView(page);
});

test("År: overview, pictures and every run", async ({ page }) => {
  await open(page, "År");
  await expect(page.getByRole("heading", { name: "Måned for måned" })).toBeVisible();
  await expectGoodView(page);
  await page.getByRole("button", { name: "Udforsk" }).click();
  await expect(page.getByRole("heading", { name: "Mine mærker" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Årsringen" })).toBeVisible();
  await expectGoodView(page);
  await page.getByRole("button", { name: "Alle løb" }).click();
  await expect(page.getByRole("region", { name: /^Alle løb/ })).toBeVisible();
  await expectGoodView(page);
});

test("a run becomes a film on satellite imagery that can be saved", async ({ page }) => {
  test.setTimeout(60_000);
  // The real imagery is on the internet: a plain picture stands in for every tile.
  await page.route("**/api/tiles/**", (r) => r.fulfill({ path: "public/background.jpg", contentType: "image/jpeg", headers: { "X-Tile-Provider": "dk" } }));
  await open(page, "År");
  await page.getByRole("button", { name: "Alle løb" }).click();
  await page.getByRole("region", { name: /^Alle løb/ }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Lav film på satellitbillede" }).click();
  const save = page.getByRole("button", { name: "Gem som film" });
  await expect(save).toBeEnabled();
  await expect(page.getByRole("img", { name: /^Film af/ })).toBeVisible();
  // One photo carries a geotag on the route, the other none: the first finds its own place, the second is placed by hand.
  await page.getByLabel("Tilføj billeder fra turen").setInputFiles(["e2e/photo-with-place.jpg", "e2e/photo-without-place.jpg"]);
  await expect(page.getByText("Placeret ud fra billedets geotag.")).toBeVisible();
  await expect(page.getByText(/Billedet har ikke noget sted med/)).toBeVisible();
  await page.getByRole("slider", { name: /^Billede 2/ }).press("End");
  await expect(page.getByText("Du har selv valgt stedet.")).toBeVisible();
  await expectGoodView(page);
  const download = page.waitForEvent("download", { timeout: 40_000 });
  await save.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.(mp4|webm)$/);
  await file.saveAs(test.info().outputPath("film"));
  expect(statSync(test.info().outputPath("film")).size).toBeGreaterThan(20_000);
});

test("Familie", async ({ page }) => {
  await open(page, "Familie");
  await expect(page.getByRole("heading", { name: "Nyt i familien" })).toBeVisible();
  await expectGoodView(page);
});

test("Mere: my sources and admin", async ({ page }) => {
  await open(page, "Mere");
  await expect(page.getByRole("heading", { name: "Garmin Connect" })).toBeVisible();
  await expectGoodView(page);
  await page.getByRole("button", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("button", { name: "Synkronisér" })).toBeVisible();
  await expectGoodView(page);
});

test("a planned run is added, edited and deleted", async ({ page }, testInfo) => {
  const note = `Browsertest ${testInfo.project.name} ${testInfo.retry}`;
  const day = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  await open(page, "Plan");

  await page.getByRole("button", { name: "Tilføj træning" }).click();
  const add = page.getByRole("dialog", { name: "Tilføj træning" });
  await expectGoodView(page);
  await add.getByLabel("Dato").fill(day);
  await add.getByLabel("Type").selectOption({ label: "Intervaller" });
  await add.getByLabel("Mål i").selectOption({ label: "Afstand" });
  await add.getByLabel("Kilometer").fill("7");
  await add.getByLabel("Noter").fill(note);
  await add.getByRole("button", { name: "Tilføj træning" }).click();
  await expect(add).toHaveCount(0);

  await page.reload(); // from the database, not from the page
  await open(page, "Plan");
  const row = page.getByRole("region", { name: /^Planlagte løb/ }).getByRole("row", { name: /Intervaller/ });
  await expect(row).toContainText("7");
  await row.getByRole("button", { name: "Rediger" }).click();
  const edit = page.getByRole("dialog", { name: "Rediger træning" });
  await expect(edit.getByLabel("Noter")).toHaveValue(note);
  await expectGoodView(page);
  await edit.getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog", { name: "Slet træningen?" }).getByRole("button", { name: "Slet træningen" }).click();
  await expect(row).toHaveCount(0);
});

test("the keyboard can scroll the charts on a small screen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The charts only scroll on a small screen");
  await open(page, "Plan");
  const chart = page.getByRole("region", { name: /^Ugens plan, / });
  await chart.focus();
  const before = await chart.evaluate((el) => el.scrollLeft);
  await page.keyboard.press(before > 0 ? "ArrowLeft" : "ArrowRight");
  await expect.poll(() => chart.evaluate((el) => el.scrollLeft)).not.toBe(before);
});
