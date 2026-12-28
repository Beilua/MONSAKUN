// membaca dan memvalidasi pengaturan server dari variabel lingkungan
import { randomBytes } from "node:crypto";

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  const cloud = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY);
  const demo = !cloud && !production && env.LOCAL_DEMO === "1";
  const host = production ? "0.0.0.0" : "127.0.0.1";
  const adminUser = env.ADMIN_USER || "guru";
  const adminPassword = env.ADMIN_PASSWORD || "";
  const adminClass = env.ADMIN_CLASS?.trim() || "4A";
  const registrationClass = env.REGISTRATION_CLASS?.trim() || adminClass;
  if ([adminClass, registrationClass].some((name) => name.length > 10 || name.includes("\0"))) {
    throw new Error("ADMIN_CLASS dan REGISTRATION_CLASS maksimal 10 karakter.");
  }
  if (production && (!cloud || Buffer.byteLength(env.SESSION_SECRET || "") < 32)) {
    throw new Error("Production memerlukan Supabase dan SESSION_SECRET minimal 32 byte.");
  }
  if (adminPassword && (adminPassword.length < 12 || adminPassword.length > 256)) {
    throw new Error("ADMIN_PASSWORD harus 12 sampai 256 karakter.");
  }
  if (adminUser !== adminUser.trim() || adminUser.length > 30 || adminUser.includes("\0")) {
    throw new Error("ADMIN_USER tidak valid.");
  }
  const port = Number(env.PORT ?? 3000);
  if (!/^\d+$/.test(env.PORT ?? "3000") || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT harus berupa nomor port yang valid.");
  }
  const secret = env.SESSION_SECRET || randomBytes(32);
  return {
    production, cloud, demo, host, port, secret, adminUser, adminPassword, adminClass, registrationClass,
    classCode: env.KODE_KELAS, trustedProxies: env.TRUST_PROXY_IPS || "",
  };
}
