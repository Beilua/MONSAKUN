// memuat pengaturan lokal dari berkas lingkungan sebelum perintah dijalankan
export function loadEnv() {
  try {
    process.loadEnvFile();
  }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
