import { fileURLToPath } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url)); // also right for Windows and for folders with spaces

export default defineConfig({
  plugins: process.env.VITEST ? [] : [reactRouter()],
  resolve: { alias: { "@api": at("../packages/api-client/src/index.ts"), "~": at("./app") } },
  server: { fs: { allow: [".."] } },
});
