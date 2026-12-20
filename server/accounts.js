import { scrypt, randomBytes, timingSafeEqual, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { teks, wajib } from "./request.js";

const scryptAsync = promisify(scrypt);
export const hash = async (password, salt = randomBytes(16).toString("hex")) => {
  const key = await scryptAsync(password, salt, 32);
  return `${salt}:${key.toString("hex")}`;
};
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
export const publik = ({ password, progress_version, survey_base, survey_answers, unlocked_level, ...u }) => u;

export async function bacaSiswa(store, body, kelas, lama) {
  const username = teks(body.username, 30, "NIS"), nama = teks(body.nama, 80, "Nama");
  wajib(username && nama, "NIS dan nama wajib diisi.");
  const pw = kataSandi(body.password === undefined && lama ? "" : body.password, Boolean(lama));
  const requestedClass = teks(body.kelas ?? "", 10, "Kelas");
  wajib(!requestedClass || requestedClass === kelas, "Siswa harus berada di kelas guru.", 403);
  const [sama] = await store.list("users", { username });
  wajib(!sama || sama.id === lama?.id, "NIS/username sudah dipakai.", 409);
  return {
    ...(lama ? {} : { id: randomUUID(), role: "siswa", hobi: "", cita: "", pelajaran: "", karakter: 1 }),
    username, nama, kelas, ...(pw ? { password: await hash(pw) } : {}),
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
    if (body.karakter !== undefined) {
      wajib(Number.isInteger(body.karakter) && body.karakter >= 0 && body.karakter < 8, "Karakter tidak valid.");
      changes.karakter = body.karakter;
    }
    const u = Object.keys(changes).length
      ? await store.updateUser({ id: user.id, role: "siswa" }, changes) : user;
    wajib(u, "Silakan masuk dulu.", 401);
    return { user: publik(u) };
  });
}
