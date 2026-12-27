const { chromium } = require("../frontend/node_modules/@playwright/test");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname,"../demo");
const mime = {".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".svg":"image/svg+xml"};
const files = new Set(["index.html","styles.css","app.js","data.json","icon.svg"]);
const server = http.createServer((req,res)=>{
  const file=new URL(req.url,"http://localhost").pathname.slice(1)||"index.html";
  if(!files.has(file)){res.writeHead(404);res.end();return;}
  res.setHeader("Content-Type",mime[path.extname(file)]);
  fs.createReadStream(path.join(root,file)).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const browser=await chromium.launch(process.platform==="win32"?{channel:"chrome"}:{});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1050}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base);
    await page.getByRole("heading",{name:"Inventory overview"}).waitFor();
    assert.equal(await page.locator(".metric").count(),4);
    await page.getByRole("button",{name:"Consumption",exact:true}).click();
    await page.getByLabel("Date range").selectOption("30");
    await page.getByLabel("Filter warehouse").selectOption({index:1});
    await page.getByRole("link",{name:"Inventory",exact:true}).click();
    await page.getByLabel("Filter products").fill("USB");
    await page.locator("[data-product]").first().click();
    assert.equal(await page.locator("dialog[open]").count(),1);
    await page.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("link",{name:"Forecasting",exact:true}).click();
    await page.getByLabel("Product location").selectOption({index:1});
    await page.getByRole("link",{name:"Procurement",exact:true}).click();
    await page.locator("[data-order]").first().click();
    await page.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("link",{name:"Reports",exact:true}).click();
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:"Export CSV"}).click();
    assert.equal((await download).suggestedFilename(),"intellistock-inventory.csv");
    await page.getByRole("button",{name:"Toggle color theme"}).click();
    assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
    assert.deepEqual(errors,[]);
    await page.close();
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
    await mobile.goto(base);
    await mobile.getByRole("heading",{name:"Inventory overview"}).waitFor();
    await mobile.getByRole("button",{name:"Open navigation"}).click();
    await mobile.getByRole("link",{name:"Alerts",exact:true}).click();
    await mobile.getByRole("heading",{name:"Alerts",exact:true}).waitFor();
    console.log("Read-only demo desktop and mobile checks passed.");
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
