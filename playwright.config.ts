import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// Recorridos de punta a punta contra la app compilada y la base local con el seed demo.
// Requiere: `docker compose up -d`, `pnpm db:migrate`, `pnpm db:seed` y `pnpm build`.
const PORT = 3200;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    {
      name: "escritorio",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      testIgnore: /responsive/,
    },
    { name: "telefono", use: { ...devices["Pixel 7"] }, testMatch: /responsive/ },
  ],
  webServer: {
    command: `pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
