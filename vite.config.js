import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  // Der Smoke-Test baut ohne .env.local, damit er nie Firebase anspricht.
  envDir: mode === "smoke" ? "tests" : ".",
  build: {
    // firebase-logic.ts nutzt Top-Level-Await
    target: "esnext",
  },
}));
