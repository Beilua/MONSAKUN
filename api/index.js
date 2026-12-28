// menyiapkan layanan api untuk lingkungan vercel dan meneruskan permintaan ke aplikasi server
import { createApp } from "../server/app.js";
import { createAuth } from "../server/auth.js";
import { readConfig } from "../server/config.js";
import { seed } from "../server/seed.js";
import { createStore } from "../server/store.js";

const env = { ...process.env, NODE_ENV: "production" };
let initialization;

async function initialize() {
  const config = readConfig(env);
  const store = createStore(env);
  await store.ready();
  await seed(store, config);
  const auth = createAuth(store, config);
  return createApp({ store, auth }).listeners("request")[0];
}

export default async function handler(req, res) {
  if (req.method === "GET" && req.url === "/healthz") {
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true }));
  }
  let handleRequest;
  try {
    initialization ??= initialize().catch((error) => {
      initialization = undefined;
      throw error;
    });
    handleRequest = await initialization;
  }
  catch (error) {
    console.error(error.message);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Retry-After", "5");
    res.writeHead(503, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: false, error: "Penyimpanan sedang disiapkan. Coba lagi." }));
  }
  return handleRequest(req, res);
}
