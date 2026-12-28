// menghubungkan konfigurasi penyimpanan autentikasi dan server serta mengatur kesiapan layanan
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createApp } from "./app.js";
import { createAuth } from "./auth.js";
import { readConfig } from "./config.js";
import { seed } from "./seed.js";
import { createStore, StoreUnavailable } from "./store.js";

export async function startServer(env = process.env) {
  const config = readConfig(env);
  const { cloud, host, port } = config;
  const store = createStore(env);
  const auth = createAuth(store, config);
  let ready = false;
  const server = createApp({ store, auth, isReady: () => ready });
  const stopped = new AbortController();
  const timers = [];

  function maintain(fn, interval) {
    const run = () => fn().catch((error) => console.error(error.message));
    timers.push(setInterval(run, interval).unref());
    return run;
  }

  // menjadwalkan pembersihan sesi dan catatan pembatasan yang kedaluwarsa
  function startMaintenance() {
    const cleanup = maintain(() => store.removeExpiredSessions(Date.now()), 3600e3);
    maintain(auth.bersihkanBatas, 60e3);
    void cleanup();
  }

  // memeriksa skema dan menyiapkan data awal dengan jeda bertambah jika layanan belum tersedia
  async function initializeCloud() {
    let wait = 250;
    while (!stopped.signal.aborted) {
      try {
        await store.ready();
        if (stopped.signal.aborted) return;
        await seed(store, config);
        if (stopped.signal.aborted) return;
        ready = true;
        startMaintenance();
        return;
      }
      catch (error) {
        if (stopped.signal.aborted) return;
        console.error(error.message);
        if (!(error instanceof StoreUnavailable)) return;
      }
      try {
        await delay(wait, undefined, { ref: false, signal: stopped.signal });
      }
      catch (error) {
        if (error.name !== "AbortError") throw error;
        return;
      }
      wait = Math.min(wait * 2, 15_000);
    }
  }

  // menghentikan pekerjaan berkala dan melepaskan kunci penyimpanan saat server ditutup
  server.once("close", () => {
    ready = false;
    stopped.abort();
    for (const timer of timers) clearInterval(timer);
    store.release?.().catch((error) => console.error(error.message));
  });

  try {
    await store.acquire?.();
    if (!cloud) {
      await seed(store, config);
      ready = true;
    }
    server.listen(port, host);
    await once(server, "listening");
  }
  catch (error) {
    await store.release?.();
    throw error;
  }

  console.log(`MonHeroes berjalan di http://${host}:${server.address().port} | data: ${store.nama}`);
  if (cloud) {
    initializeCloud().catch((error) => console.error(error.message));
  }
  else {
    startMaintenance();
  }
  return server;
}
