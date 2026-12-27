import { test, expect } from "@playwright/test";
test("overview filters and chart views", async ({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Inventory overview"})).toBeVisible();
  await expect(page.getByText("Inventory watchlist")).toBeVisible({timeout:45000});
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

test("purchase request and notification controls", async ({page})=>{
  await page.goto("/procurement");
  await page.getByRole("button",{name:"Purchase requests"}).click();
  await page.getByRole("button",{name:"New request"}).click();
  await expect(page.getByRole("dialog",{name:"New purchase request"})).toBeVisible();
  await page.getByRole("button",{name:"Add item"}).click();
  await expect(page.getByLabel("Quantity")).toHaveCount(2);
  await page.getByLabel("Close",{exact:true}).click();
  await page.goto("/alerts");
  await page.getByRole("button",{name:"Notification preferences"}).click();
  await expect(page.getByRole("dialog",{name:"Notification preferences"})).toBeVisible();
  const stock=page.getByRole("checkbox",{name:"Stock level"});
  await stock.uncheck();
  await expect(stock).not.toBeChecked();
  await stock.check();
  await page.getByRole("button",{name:"Done"}).click();
  await page.getByRole("button",{name:"Workspace delivery"}).click();
  await expect(page.getByRole("dialog",{name:"Workspace delivery"})).toBeVisible();
  await expect(page.getByLabel("Minimum priority")).toBeVisible();
});

test.describe("offline workflow", ()=>{
  test.use({serviceWorkers:"block"});
test("offline movement is queued for review", async ({page,context})=>{
  await page.goto("/movements");
  await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem("intellistock-offline-snapshot-v1")),{timeout:45000}).toBe(true);
  await page.getByRole("button",{name:"Record movement"}).click();
  const dialog=page.getByRole("dialog",{name:"Record stock movement"});
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Product").selectOption({index:1});
  await dialog.getByLabel("Warehouse").selectOption({index:1});
  await dialog.getByLabel("Reason").fill("Offline test");
  await context.setOffline(true);
  await dialog.getByRole("button",{name:"Record movement"}).click();
  await expect(page.getByText("Movement queued for synchronization")).toBeVisible();
  const queued=await page.evaluate(()=>JSON.parse(localStorage.getItem("intellistock-movement-queue-v1")||"[]"));
  expect(queued).toHaveLength(1);
  expect(queued[0].state).toBe("pending");
  await context.route("**/api/movements/sync",route=>route.fulfill({status:201,contentType:"application/json",body:"{}"}));
  await context.setOffline(false);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("intellistock-movement-queue-v1")||"[]").length),{timeout:30000}).toBe(0);
});
});

test("cached inventory opens after an offline reload", async ({page,context})=>{
  await page.goto("/inventory");
  await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem("intellistock-offline-snapshot-v1")),{timeout:45000}).toBe(true);
  await page.evaluate(async ()=>{
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller) await new Promise<void>(resolve=>
      navigator.serviceWorker.addEventListener("controllerchange",()=>resolve(),{once:true}));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading",{name:"Inventory",exact:true})).toBeVisible({timeout:30000});
  await expect(page.locator("tbody tr").first()).toBeVisible({timeout:30000});
});

