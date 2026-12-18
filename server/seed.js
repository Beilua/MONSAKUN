import { randomUUID } from "node:crypto";
import { cocok, hash } from "./accounts.js";
import { buatSoal } from "./soal.js";
import { StoreConflict } from "./store.js";

const DEMO_PASSWORD = "guru123";

export async function seed(store, { demo, adminUser, adminPassword, adminClass }) {
  const guru = await store.list("users", { role: "guru" });
  if (!guru.length && !adminPassword && !demo) {
    throw new Error("Isi ADMIN_PASSWORD sebelum membuat akun guru.");
  }
  for (const u of guru) {
    if (demo && !adminPassword) {
      break;
    }
    if (await cocok(DEMO_PASSWORD, u.password)) {
      if (!adminPassword || u.username !== adminUser) {
        throw new Error("Akun guru masih memakai sandi demo. Atur ADMIN_USER dan ADMIN_PASSWORD untuk menggantinya.");
      }
      await store.updateUser({ id: u.id, role: "guru" }, { password: await hash(adminPassword) });
    }
  }
  const baru = async (role, username, pw, nama, kelas = adminClass) => ({
    id: randomUUID(), role, username, password: await hash(pw), nama, kelas, hobi: "", cita: "", pelajaran: "", karakter: 1,
  });
  if (!await store.exists("questions")) {
    await store.seedQuestions(buatSoal().map((q) => ({ ...q, kelas: adminClass, archived: false })));
  }
  if (!guru.length) {
    if ((await store.list("users", { username: adminUser })).some((u) => u.role !== "guru")) {
      throw new Error("ADMIN_USER sudah dipakai oleh siswa.");
    }
    const akunAwal = [await baru("guru", adminUser, adminPassword || DEMO_PASSWORD, "Guru Kelas")];
    if (demo && !await store.exists("users") && adminUser !== "000123") {
      akunAwal.push(await baru("siswa", "000123", "siswa123", "Siswa Contoh"));
    }
    try {
      await store.save("users", akunAwal);
    }
    catch (error) {
      if (!(error instanceof StoreConflict) || !(await store.list("users", { role: "guru", username: adminUser })).length) {
        throw error;
      }
    }
  }
}
