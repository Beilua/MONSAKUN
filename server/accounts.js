// mengolah kata sandi dan data akun serta menangani pembacaan dan perubahan profil siswa
import { scrypt, randomBytes, timingSafeEqual, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { STARTER_CHARACTER, ownedCharacters } from "./rewards.js";
import { teks, wajib } from "./request.js";

const scryptAsync = promisify(scrypt);
// menyimpan hasil olahan kata sandi beserta garam acak untuk pemeriksaan berikutnya
export const hash = async (password, salt = randomBytes(16).toString("hex")) => {
  const key = await scryptAsync(password, salt, 32);
  return `${salt}:${key.toString("hex")}`;
};
// membandingkan hasil olahan kata sandi masukan dengan nilai tersimpan
export async function cocok(password, saved) {
  if (typeof saved !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(saved)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(await hash(password, saved.split(":")[0])), Buffer.from(saved));
}

function kataSandi(value, kosong = false) {
  wajib(typeof value === "string" && value.length <= 256 && (value.length >= 6 || (kosong && value === "")),
    "Kata sandi harus 6 sampai 256 karakter.");
  return value;
}
// membentuk objek pengguna yang aman dikirim ke antarmuka
export const publik = ({ password, username, progress_version, survey_base, survey_answers, unlocked_level, reward_revision, reward_claims, diamond_balance, owned_characters, ...u }) => u;

async function cekNamaSiswa(store, nama, id) {
  const matches = await store.list("users", { role: "siswa", nama });
  wajib(matches.every((student) => student.id === id),
    "Nama ini sudah dipakai. Tambahkan nama belakang atau inisial.", 409);
}

// memvalidasi data akun baru atau perubahan profil dan menjaga identitas tetap unik
export async function bacaSiswa(store, body, kelas, lama) {
  const nama = teks(body.nama, 80, "Nama");
  wajib(nama, "Nama wajib diisi.");
  const pw = kataSandi(body.password === undefined && lama ? "" : body.password, Boolean(lama));
  const requestedClass = teks(body.kelas ?? "", 10, "Kelas");
  wajib(!requestedClass || requestedClass === kelas, "Siswa harus berada di kelas guru.", 403);
  if (nama !== lama?.nama) await cekNamaSiswa(store, nama, lama?.id);
  const id = lama?.id ?? randomUUID();
  return {
    ...(lama ? {} : { id, username: id, role: "siswa", hobi: "", cita: "", pelajaran: "", karakter: STARTER_CHARACTER }),
    nama, kelas, ...(pw ? { password: await hash(pw) } : {}),
  };
}

export function accountRoutes(route, store) {
  route("GET", "/api/me", "any", async ({ user }) => ({ user: publik(user) }));
  route("PUT", "/api/me", "siswa", async ({ user, body }) => {
    const changes = {};
    for (const field of ["nama", "hobi", "cita", "pelajaran"]) {
      if (body[field] !== undefined) {
        changes[field] = teks(body[field], 80, field);
      }
    }
    wajib(changes.nama ?? user.nama, "Nama wajib diisi.");
    if (changes.nama !== undefined && changes.nama !== user.nama) await cekNamaSiswa(store, changes.nama, user.id);
    if (body.karakter !== undefined) {
      wajib(Number.isInteger(body.karakter) && body.karakter >= 0 && body.karakter < 8, "Karakter tidak valid.");
      wajib(ownedCharacters(user).includes(body.karakter), "Karakter masih terkunci.", 403);
      changes.karakter = body.karakter;
    }
    const u = Object.keys(changes).length
      ? await store.updateUser({ id: user.id, role: "siswa" }, changes) : user;
    wajib(u, "Silakan masuk dulu.", 401);
    return { user: publik(u) };
  });
}
