// mengatur ulang akun guru melalui terminal dengan membaca pengaturan penyimpanan yang aktif
import { stdin, stderr } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { cocok, hash } from "./accounts.js";
import { readConfig } from "./config.js";
import { loadEnv } from "./load-env.js";
import { createStore } from "./store.js";

async function resetAdmin() {
  if (!stdin.isTTY || !stderr.isTTY) {
    throw new Error("Jalankan reset langsung dari terminal untuk memasukkan kata sandi secara privat.");
  }
  loadEnv();
  const { adminUser, adminClass } = readConfig();
  const lookupStore = createStore();
  const account = { username: adminUser, kelas: adminClass, role: "guru" };
  const [teacher] = await lookupStore.list("users", account);
  if (!teacher) {
    throw new Error("Akun guru sesuai ADMIN_USER dan ADMIN_CLASS tidak ditemukan.");
  }

  const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const terminal = createInterface({ input: stdin, output: muted, terminal: true, historySize: 0 });
  const interrupted = new AbortController();
  terminal.once("SIGINT", () => interrupted.abort());
  terminal.once("close", () => interrupted.abort());
  const options = { signal: interrupted.signal };
  let password;
  try {
    stderr.write(`Akun guru: ${teacher.username} (kelas ${teacher.kelas}) · ${lookupStore.nama}\n`);
    stderr.write("Kata sandi baru (12–256 karakter, tidak ditampilkan): ");
    password = await terminal.question("", options);
    stderr.write("\nUlangi kata sandi baru: ");
    const confirmation = await terminal.question("", options);
    stderr.write("\n");
    if (password.length < 12 || password.length > 256 || !password.trim() || password.includes("\0")) {
      throw new Error("Kata sandi harus 12 sampai 256 karakter dan tidak boleh kosong.");
    }
    if (password !== confirmation) throw new Error("Kedua kata sandi tidak sama.");
  } finally {
    terminal.close();
  }

  const store = createStore();
  try {
    await store.acquire?.();
    const [current] = await store.list("users", { ...account, id: teacher.id });
    if (current?.password !== teacher.password) {
      throw new Error("Akun sudah berubah. Jalankan reset ulang.");
    }
    if (await cocok(password, teacher.password)) {
      throw new Error("Pilih kata sandi yang berbeda dari kata sandi saat ini.");
    }
    const changed = await store.updateUser({ ...account, id: teacher.id, password: teacher.password }, { password: await hash(password) });
    if (!changed || !await cocok(password, changed.password)) {
      throw new Error("Reset tidak terkonfirmasi. Periksa login sebelum mencoba ulang.");
    }
    console.log("Kata sandi guru berhasil diubah. Silakan masuk kembali menggunakan kata sandi baru.");
  } finally {
    await store.release?.();
  }
}

try {
  await resetAdmin();
} catch (error) {
  console.error(error.name === "AbortError" ? "\nReset dibatalkan." : error.message);
  process.exitCode = 1;
}
