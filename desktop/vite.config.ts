import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const devCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' ws://127.0.0.1:5173 http://127.0.0.1:5173",
].join("; ");

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "codle-dev-csp",
      transformIndexHtml(html, context) {
        // The React refresh preamble is inline in development. The packaged
        // build keeps the strict CSP in index.html.
        if (!context.server) return html;
        return html.replace(/content="default-src[^"]*"/, `content="${devCsp}"`);
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
