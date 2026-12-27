const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} :
    process.platform === "win32" ? {channel:"chrome"} : {});
  const folder = path.resolve(__dirname, "../../docs/screenshots");
  fs.mkdirSync(folder, {recursive:true});
  for (const [name,viewport] of [["desktop",{width:1440,height:1500}],["mobile",{width:390,height:844}]]) {
    const page = await browser.newPage({viewport, deviceScaleFactor:1});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.env.BASE_URL || "http://127.0.0.1:3000", {waitUntil:"networkidle",timeout:120000});
    await page.getByText("Inventory watchlist").waitFor({timeout:120000});
    await page.waitForTimeout(1000);
    await page.screenshot({path:path.join(folder,name+".png"),fullPage:true});
    console.log(name, "captured", errors.length ? errors : "no page errors");
    await page.close();
  }
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});

