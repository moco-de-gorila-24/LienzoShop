/// <reference types="node" />
import { getRequestListener } from "@hono/node-server";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** Serves the API in `npm run dev`; in production Vercel does (api/index.ts). */
function api(): Plugin {
  return {
    name: "api",
    configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, server.config.root, ["VITE_", "DATABASE_URL"]));
      const listener = getRequestListener(async (request) => {
        const { app } = await server.ssrLoadModule("/server/index.ts");
        return app.fetch(request);
      });
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith("/api/")) void listener(req, res);
        else next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), api()],
});
