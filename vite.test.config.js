// Local test mode: `npm run dev:test`. Runs the app against an in-memory copy
// of the menu, so nothing reaches the live database or Telegram. Changes last
// until the server restarts.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createTestBackend } from "./scripts/test-mode/backend.js";

const env = (name, value) => [`import.meta.env.${name}`, value];

export default defineConfig(({ command }) => {
  if (command !== "serve") throw new Error("Test mode is for local use only.");

  return {
    envDir: false, // never read .env files: they hold the live settings
    cacheDir: "node_modules/.vite-test",
    server: { host: true, port: 5180, strictPort: true },
    define: Object.fromEntries([
      // The fake backend is served by this same server.
      env("VITE_SUPABASE_URL", "window.location.origin"),
      env("VITE_SUPABASE_PUBLISHABLE_KEY", JSON.stringify("test")),
      env("VITE_ADMIN_PATH", JSON.stringify("admin")),
      env("VITE_BASE_URL", JSON.stringify("")),
      env("VITE_NUM_TABLES", JSON.stringify("5")),
      env("VITE_STAFF_PIN", JSON.stringify("1234")),
    ]),
    plugins: [
      react(),
      {
        name: "test-backend",
        configureServer(server) {
          server.middlewares.use(createTestBackend());
          const print = server.printUrls;
          server.printUrls = () => {
            print();
            console.log(
              "\n  TEST MODE: fake data, nothing is saved to the live menu." +
                "\n  Admin: add /admin to an address above. Any email and password work." +
                "\n  Restart to reset the data.\n",
            );
          };
        },
        transformIndexHtml: () => [
          {
            tag: "style",
            children:
              '@media screen{body::after{content:"TEST MODE";position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:99999;padding:1px 10px;border-radius:0 0 8px 8px;background:#f2cd84;color:#1b3a2d;font:700 11px/16px system-ui,sans-serif;pointer-events:none}}',
            injectTo: "head",
          },
        ],
      },
    ],
  };
});
