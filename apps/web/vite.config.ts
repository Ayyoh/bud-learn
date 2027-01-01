import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  const { API_PORT = "3000" } = loadEnv(mode, root, "API_");
  return {
    // Vercel lets at most 4.5 MB through in one request on its free plan, a little of which isn't the file itself.
    define: { "import.meta.env.VITE_UPLOAD_MAX_MB": JSON.stringify(process.env.VITE_UPLOAD_MAX_MB ?? (process.env.VERCEL ? "4" : "")) },
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      port: 5173,
      strictPort: true,
      // Same origin for pages and API, so session cookies work without CORS.
      proxy: { "/api": `http://localhost:${API_PORT}` },
    },
    test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"], setupFiles: "src/test-setup.ts", testTimeout: 15_000 },
  };
});
