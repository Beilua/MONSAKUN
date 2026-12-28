// menjalankan server node dan menutupnya saat menerima sinyal penghentian
import { loadEnv } from "./load-env.js";
import { pathToFileURL } from "node:url";
import { startServer } from "./startup.js";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnv();
  const server = await startServer();
  let stopping = false;
  const stop = (code) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    server.close();
    server.closeAllConnections();
  };
  const interrupt = () => stop(130);
  const terminate = () => stop(143);
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", terminate);
}
