import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: "./test/global-setup.ts",
    // Whole battles are played in one test, while the other files keep the database busy.
    testTimeout: 15_000,
  },
});
