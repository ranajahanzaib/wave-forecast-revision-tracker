import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

test("landing trace uses archived values and navigates into the observatory", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /The ocean changes/ }),
  ).toBeVisible();
  await expect(
    page.getByText(/ECMWF WAM · actual archived values/),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /real forecast snapshots/ }),
  ).toBeVisible();
  await mkdir("../../docs/screenshots", { recursive: true });
  await page.screenshot({
    path: "../../docs/screenshots/wavetrace-home.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: /Explore the observatory/ }).click();
  await expect(
    page.getByRole("heading", { name: "Forecast observatory" }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: /Forecast revision matrix/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.screenshot({
    path: "../../docs/screenshots/wavetrace-tablet.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const populated = page
    .getByRole("button", { name: /target, .*snapshot/ })
    .first();
  await expect(populated).toBeVisible();
  await populated.click();
  await expect(page.getByText("Forecast inspector")).toBeVisible();
  await expect(page.locator(".inspector-value")).not.toContainText("—");
});

test("methodology and mobile workspace remain readable", async ({ page }) => {
  await page.goto("/methodology");
  await expect(
    page.getByText(/Forecast revisions measure how predictions change/),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/observatory");
  await expect(
    page.getByRole("heading", { name: "Forecast observatory" }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: /Forecast revision matrix/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play forecast history" }),
  ).toBeVisible();
  const layout = await page.evaluate(() => {
    window.scrollTo({ left: 700, behavior: "instant" });
    return {
      pageCanScrollHorizontally: window.scrollX !== 0,
      bodyOverflow: getComputedStyle(document.body).overflowX,
      contentRight: Math.ceil(
        document.querySelector(".main-workspace")!.getBoundingClientRect()
          .right,
      ),
      viewport: window.innerWidth,
    };
  });
  expect(layout.pageCanScrollHorizontally).toBe(false);
  expect(layout.bodyOverflow).toBe("hidden");
  expect(layout.contentRight).toBeLessThanOrEqual(layout.viewport);
  await mkdir("../../docs/screenshots", { recursive: true });
  await page.screenshot({
    path: "../../docs/screenshots/wavetrace-mobile.png",
  });
});

test("every research route responds with release-backed content", async ({
  page,
}) => {
  const routes = [
    ["/revisions", "Revision event explorer"],
    ["/stability", "Forecast stability"],
    ["/lead-time", "Lead-time analysis"],
    ["/models", "Model comparison"],
    ["/harbours", "Harbour network"],
    ["/thresholds", "Threshold analysis"],
    ["/verification", "Forecast verification"],
    ["/data-explorer", "Data explorer"],
    ["/sources", "Sources & coverage"],
  ] as const;

  for (const [route, title] of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator(".source-line").last()).toBeVisible();
    await expect(page.getByText("Loading source-backed analysis…")).toHaveCount(
      0,
    );
  }

  await page.goto("/data-explorer");
  await expect(
    page.getByText(/Showing 1–100 of 5,936 source rows/),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Export this page · CSV/ }),
  ).toHaveAttribute("href", /format=csv/);
  await page.getByRole("button", { name: "NEXT" }).click();
  await expect(
    page.getByText(/Showing 101–200 of 5,936 source rows/),
  ).toBeVisible();

  await page.goto("/harbours");
  await expect(page.locator(".harbour-map-canvas")).toBeVisible();
  await expect(page.locator(".harbour-map-canvas")).toHaveAttribute(
    "data-map-ready",
    "true",
    { timeout: 15000 },
  );
  await expect(
    page.locator(".harbour-map-canvas canvas.maplibregl-canvas"),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await mkdir("../../docs/screenshots", { recursive: true });
  await page.screenshot({
    path: "../../docs/screenshots/wavetrace-harbours.png",
    fullPage: true,
  });
  await expect(page.locator(".harbour-map-list button")).toHaveCount(16);
  await page
    .getByRole("combobox", { name: "Harbour map metric" })
    .selectOption("mean_absolute_revision");
  await expect(
    page.locator(".harbour-map-list button").first().locator("b"),
  ).not.toHaveText("—");
  await page
    .getByRole("combobox", { name: "Harbour map metric" })
    .selectOption("threshold_crossings");
  await expect(
    page.getByRole("spinbutton", { name: "Map wave-height threshold" }),
  ).toBeVisible();
  await page.locator(".harbour-map-list button").first().click();
  await expect(
    page.locator(".harbour-map-inspector .method-link"),
  ).toHaveAttribute("href", /\/harbours\//);

  await page.goto("/harbours/ambalangoda");
  await expect(
    page.getByRole("heading", { name: "Ambalangoda" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Wave height forecast/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /revision waterfall/ }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Waterfall variable" })
    .selectOption("wave_period_max_s");
  await expect(
    page.getByRole("img", { name: /Wave period revision waterfall/ }),
  ).toBeVisible();
  await expect
    .poll(() => page.locator(".waterfall-chart [role=button]").count())
    .toBeGreaterThan(2);
  await page.screenshot({
    path: "../../docs/screenshots/wavetrace-waterfall.png",
    fullPage: true,
  });
});
