import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API is `python -m tool.app` in backend/ (port 8787), and /config.json says "local",
// so there is no sign-in. In production Terraform writes /config.json with the Cognito client.
export default defineConfig({
  plugins: [
    react(),
    {
      name: "local-config",
      configureServer: (s) => { s.middlewares.use("/config.json", (_q, r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify(process.env.RELVAL_CONFIG ? JSON.parse(process.env.RELVAL_CONFIG) : { local: true })); }); },
    },
  ],
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8787" } },
});
