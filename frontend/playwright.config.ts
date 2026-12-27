import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir:"./tests",
  timeout:60000,
  use:{baseURL:process.env.BASE_URL || "http://127.0.0.1:3000", trace:"retain-on-failure"},
  projects:[
    {name:"desktop",use:{...devices["Desktop Chrome"], ...(process.env.CHROME_PATH ? {launchOptions:{executablePath:process.env.CHROME_PATH}} : process.platform==="win32"?{channel:"chrome"}:{})}},
    {name:"mobile",use:{...devices["Pixel 7"], ...(process.env.CHROME_PATH ? {launchOptions:{executablePath:process.env.CHROME_PATH}} : process.platform==="win32"?{channel:"chrome"}:{})}}
  ]
});

