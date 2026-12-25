import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: process.env.VITEST ? [] : [reactRouter()],
  resolve: { alias: { "@api": new URL("../packages/api-client/src/index.ts", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "~": new URL("./app", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") } },
  server: { fs: { allow: [".."] } },
});
