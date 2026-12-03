import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // firebase-logic.ts nutzt Top-Level-Await
    target: "esnext",
  },
});
