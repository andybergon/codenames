import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { createInference, inferenceHandler } from "../server/play-inference.js";
import { loadPartnerEngine } from "../server/partner-engine.js";
import { partnerHandler } from "../server/partner-inference.js";
import { PARTNER_VERSION, SERVER_MODEL_ID } from "../src/play/inference-models.js";

// Serve the compiled app only. Private model caches stay outside the web root.
await readFile("dist/index.html");
const partner = process.env.TREATS_HUMAN_PLAY === "1" ? await loadPartnerEngine(".") : null;
const capabilities = '<meta name="treats-inference" content="' + SERVER_MODEL_ID + '">' +
  (partner ? '<meta name="treats-partner" content="' + PARTNER_VERSION + '">' : "");
const engine = await createInference();
const server = await preview({
  configFile: false,
  envDir: false,
  preview: {
    host: "127.0.0.1", port: Number(process.env.PORT ?? 3535),
    strictPort: true, cors: false,
    allowedHosts: process.env.TREATS_HOST ? [process.env.TREATS_HOST] : [],
  },
  plugins: [{
    name: "private-play-inference",
    configurePreviewServer(server) {
      server.middlewares.use("/api/play-inference", inferenceHandler(engine, { modelId: SERVER_MODEL_ID }));
      if (partner) server.middlewares.use("/api/play-partner", partnerHandler(partner, SERVER_MODEL_ID));
      server.middlewares.use(async (req, res, next) => {
        if (!["/", "/index.html"].includes(req.url.split("?")[0])) return next();
        const page = await readFile("dist/index.html", "utf8").catch(() => null);
        if (!page) return res.writeHead(503).end();
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(page.replace("<head>", "<head>" + capabilities));
      });
    },
  }],
});
server.httpServer.on("close", engine.close);
server.printUrls();
