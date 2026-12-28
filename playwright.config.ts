import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./tests/browser',timeout:45_000,
 webServer:{command:'npm run dev -- --port 5198 --strictPort',url:'http://127.0.0.1:5198/play/',reuseExistingServer:!process.env.CI},
 use:{baseURL:'http://127.0.0.1:5198',browserName:'chromium',channel:process.env.CI?undefined:'chromium',
 launchOptions:{args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']},
 viewport:{width:1280,height:800},trace:'retain-on-failure',screenshot:'only-on-failure'}
})
