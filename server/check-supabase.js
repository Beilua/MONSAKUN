// menjalankan pemeriksaan koneksi dan kesiapan skema supabase dari terminal
import { loadEnv } from "./load-env.js";
import { readConfig } from "./config.js";
import { createStore } from "./store.js";

try {
  loadEnv();
  const store = createStore();
  const config = readConfig();
  if (!config.cloud) throw new Error("Isi SUPABASE_URL dan SUPABASE_SERVICE_KEY di .env atau environment server.");
  await store.ready();
  await Promise.all(["users", "questions", "progress", "sessions"].map(table => store.exists(table)));
  console.log("Supabase siap. Skema Monsakun dan empat tabel dapat diakses.");
  console.log(config.classCode ? "Registrasi siswa memakai kode kelas." : "Registrasi mandiri ditutup karena KODE_KELAS kosong.");
}
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
