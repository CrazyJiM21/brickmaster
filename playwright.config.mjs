import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/brickmaster/';
export default defineConfig({
    testDir: './tests',
    timeout: 60000,
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        env: { BASE_URL: '/brickmaster/' },
        url: baseURL,
    },
    use: {
        baseURL,
        locale: 'en-US',
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
    },
});
