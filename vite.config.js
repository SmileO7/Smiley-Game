import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // firebase-logic.js nutzt Top-Level-Await
    target: "esnext",
  },
});
