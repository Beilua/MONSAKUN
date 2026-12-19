export function loadEnv() {
  try {
    process.loadEnvFile();
  }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
