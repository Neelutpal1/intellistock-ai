import { test, expect } from "@playwright/test";
test("overview filters and chart views", async ({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Inventory overview"})).toBeVisible();
  await expect(page.getByText("Inventory watchlist")).toBeVisible();
  await page.getByLabel("Date range").selectOption("30");
  await page.getByRole("button",{name:"Consumption",exact:true}).click();
  await page.getByLabel("Distribution view").selectOption("category");
  await expect(page.getByRole("heading",{name:"By category"})).toBeVisible();
});
test("inventory search and details", async ({page})=>{
  await page.goto("/inventory");
  await page.getByPlaceholder("Search name or SKU").fill("IS-");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await page.locator("tbody button.cell-button").first().click();
  await expect(page.getByRole("dialog",{name:"Product details"})).toBeVisible();
  await page.getByLabel("Close",{exact:true}).click();
});
test("procurement and forecasting screens", async ({page})=>{
  await page.goto("/procurement");
  await expect(page.getByRole("heading",{name:"Procurement"})).toBeVisible();
  await page.locator("tbody button.cell-button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Close",{exact:true}).click();
  await page.goto("/forecasting");
  await expect(page.getByRole("heading",{name:"Demand forecasting"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Generate forecast"})).toBeEnabled();
});

