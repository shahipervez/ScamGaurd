import { defineConfig } from "vitest/config";

// Plain logic only: nothing here needs a phone.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
