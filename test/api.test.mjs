import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStore } from "../server/store.js";
import { buatSoal } from "../server/soal.js";
import { hitungPoin, isianBenar } from "../server/nilai.js";
const dataDir = await mkdtemp(join(tmpdir(), "monsakun-test-"));
Object.assign(process.env, {
  DATA_FILE: join(dataDir, "db.json"), PORT: "0", NODE_ENV: "test",
  SUPABASE_URL: "", SUPABASE_SERVICE_KEY: "", ADMIN_USER: "guru", ADMIN_PASSWORD: "guru123",
  KODE_KELAS: "", SESSION_SECRET: "monsakun-test-session-secret-32-bytes",
});

const bank = buatSoal();
assert.equal(bank.length, 50);
for (let l = 1; l <= 5; l++) assert.equal(bank.filter((q) => q.level === l).length, 10);
for (const q of bank) {
  assert.equal(new Set(q.cards).size, q.cards.length, q.id + " kartu kembar");
  assert.equal(q.cards.length, q.solutions[0].length + 2, q.id);
}
assert.equal(hitungPoin({ salah: 0, detik: 30, streakSebelumnya: 3, level: 3 }).poin, 198);
assert.deepEqual([0, 1, 2, 3, 7].map((salah) => hitungPoin({ salah, detik: 99, streakSebelumnya: 0, level: 1 }).poin), [100, 80, 60, 40, 40]);
assert.equal(hitungPoin({ salah: 1, detik: 5, streakSebelumnya: 0, level: 1 }).waktu, 0);
assert.ok(isianBenar(" 1/7,3/7 ; 4/7, 6/7", ["1/7, 3/7, 4/7, 6/7"]));
assert.ok(!isianBenar("3/7, 1/7, 4/7, 6/7", ["1/7, 3/7, 4/7, 6/7"]));
assert.ok(isianBenar("9/24", ["antara:1/3:1/2"]) && !isianBenar("1/2", ["antara:1/3:1/2"]));
assert.ok(isianBenar("1/2 kg", ["1/2"]) && !isianBenar("2/4", ["1/2"]));
assert.ok(!isianBenar("1.2", ["12"]));
assert.ok(!isianBenar("1/7 dan bukan 3/7", ["1/7, 3/7"]));
assert.ok(!isianBenar("1/2", ["antara:salah:2/3"]));
const contoh = (t) => (t.startsWith("antara:") ? "5/12" : t);

const { server } = await import("../server/index.js");
try {
  if (!server.listening) {
    await once(server, "listening");
  }
  const base = `http://localhost:${server.address().port}`;
  let cookie = "";
  const call = async (path, method = "GET", body, withCookie = cookie) => {
    const r = await fetch(base + "/api" + path, {
      method, headers: { cookie: withCookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const c = r.headers.get("set-cookie");
    if (c) {
      cookie = c.split(";")[0];
    }
    return { status: r.status, ...(await r.json()) };
  };
  const raw = (path, body, headers = {}) => fetch(base + "/api" + path, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body,
  });
  const masuk = (role, id, password) => call("/auth/login", "POST", { role, id, password });
  assert.equal((await call("/levels")).status, 401);
  assert.equal((await call("")).status, 404);
  const wrongMethod = await raw("/levels", "{}");
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get("allow"), "GET");
  assert.equal(wrongMethod.headers.get("cache-control"), "no-store");
  for (const invalid of ["null", "42", "[]", "{"]) {
    assert.equal((await raw("/auth/login", invalid)).status, 400);
  }
  assert.equal((await raw("/auth/login", "{}", { "Content-Type": "application/jsonp" })).status, 415);
  assert.equal((await raw("/auth/login", "{}", { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await raw("/auth/login", JSON.stringify({ id: "é".repeat(25_000) }))).status, 413);
  const streaming = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(30_000));
      controller.enqueue(new Uint8Array(30_000));
      controller.close();
    },
  });
  assert.equal((await fetch(base + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: streaming, duplex: "half",
  })).status, 413);
  assert.equal((await masuk("siswa", "000123", "salah")).status, 401);
  assert.equal((await masuk("siswa", "000123", "siswa123")).status, 200);
  assert.equal((await call("/admin/students")).status, 403);
  assert.equal((await call("/levels/2/questions")).status, 403);
  assert.equal((await call("/levels/0x1/questions")).status, 404);
  const first = `/questions/${bank[0].id}`;
  assert.equal((await call(first + "/answer", "POST", { susunan: bank[0].solutions[0] })).status, 409);
  assert.equal((await call("/me", "PUT", { hobi: {}, karakter: 8 })).status, 400);
  assert.equal((await call("/me", "PUT", { karakter: 8 })).status, 400);
  const lv1 = (await call("/levels/1/questions")).questions;
  assert.ok(!["solutions", "jawaban", "terima"].some((k) => k in lv1[0]), "kunci bocor");

  // semua 50 soal dikerjakan sampai selesai
  let total = 0;
  for (const [n, q] of bank.entries()) {
    const url = `/questions/${q.id}`;
    assert.equal((await call(url + "/start", "POST", {})).status, 200, q.id);
    if (n === 0) {
      assert.equal((await call(url + "/answer", "POST", { isian: "1/4" })).status, 409);
      const salah = await call(url + "/answer", "POST", { susunan: [...q.solutions[0]].reverse() });
      assert.equal(salah.salah, 1);
    }
    assert.equal((await call(url + "/answer", "POST", { susunan: q.solutions.at(-1) })).tersusun, true, q.id);
    const answer = () => call(url + "/answer", "POST", { isian: contoh(q.terima[0]) });
    let r;
    if (n === 0) {
      const results = await Promise.all([answer(), answer()]);
      assert.deepEqual(results.map((x) => x.poin).sort((a, b) => a - b), [0, 80]);
      r = results.find((x) => x.poin === 80);
    }
    else {
      r = await answer();
    }
    assert.equal(r.selesai, true, q.id);
    if (n === 0) assert.equal(r.poin, 80);
    if (n === 1) assert.equal(r.poin, 110);
    if (n === 4) assert.equal(r.poin, 132);
    total += r.poin;
    if (n === 18) assert.equal((await call("/leaderboard")).ranking[0].peringkat, null);
  }
  assert.equal((await call(`/questions/${bank[0].id}/answer`, "POST", { isian: "1/4" })).poin, 0);
  const [r1] = (await call("/leaderboard")).ranking;
  assert.equal(r1.peringkat, 1); assert.equal(r1.skor, total); assert.equal(r1.rata, Math.round((total / 50) * 10) / 10);
  assert.equal((await call("/levels")).levels[0].bintang, 3);
  assert.equal((await call("/me", "PUT", { hobi: "membaca", karakter: 4 })).user.hobi, "membaca");

  const reg = (o) => call("/auth/register", "POST", { nama: "Sari Dewi", password: "rahasia1", ...o });
  assert.equal((await reg({ nama: "guru" })).status, 409);
  assert.equal((await reg({ password: "123" })).status, 400);
  const r = await reg({ role: "guru" });
  assert.equal(r.user.role, "siswa"); assert.ok(!("password" in r.user));
  assert.equal((await reg({})).status, 409);
  assert.equal((await masuk("siswa", "Sari Dewi", "rahasia1")).status, 200);
  assert.equal((await call("/admin/students")).status, 403);
  const studentCookie = cookie;
  const staleCookie = r.user.id;
  assert.equal((await call("/auth/logout", "POST", {})).status, 200);
  assert.equal((await call("/me", "GET", undefined, studentCookie)).status, 401);
  assert.equal((await call("/me", "GET", undefined, `token=${staleCookie}`)).status, 401);
  assert.equal((await masuk("siswa", "Sari Dewi", "rahasia1")).status, 200);
  const beforeReset = cookie;
  assert.equal((await masuk("guru", "guru", "guru123")).status, 200);
  const teacherCookie = cookie;
  assert.equal((await call(`/admin/students/${r.user.id}`, "PUT", {
    username: "Sari Dewi", nama: "Sari Dewi", password: "sandi-baru",
  })).status, 200);
  assert.equal((await call("/me", "GET", undefined, beforeReset)).status, 401);
  assert.equal((await masuk("siswa", "Sari Dewi", "rahasia1")).status, 401);
  assert.equal((await masuk("siswa", "Sari Dewi", "sandi-baru")).status, 200);
  const afterReset = cookie;
  cookie = teacherCookie;
  assert.equal((await call("/admin/students", "POST", { username: "000124", nama: "Budi", kelas: "4A", password: "rahasia1" })).status, 200);
  assert.equal((await call("/admin/students", "POST", { username: "000124", nama: "X", password: "rahasia1" })).status, 409);
  const s = (await call("/admin/students?search=budi")).students;
  assert.equal(s.length, 1); assert.ok(!("password" in s[0]));
  const payload = {
    level: "1", nomor: "11", model: "m", jawaban: "2", terima: ["2"], cards: ["a", "b", "c"], solutions: [[0, 1, 2]],
  };
  assert.equal((await call("/admin/questions", "POST", { ...payload, level: true })).status, 400);
  assert.equal((await call("/admin/questions", "POST", { ...payload, terima: ["antara:1/0:2/3"] })).status, 400);
  const created = await Promise.all([call("/admin/questions", "POST", payload), call("/admin/questions", "POST", payload)]);
  assert.deepEqual(created.map((x) => x.status).sort(), [200, 409]);
  const baru = created.find((x) => x.status === 200).question;
  const gamePath = `/questions/${baru.id}`;
  const adminPath = `/admin/questions/${baru.id}`;
  assert.equal((await call(gamePath + "/start", "POST", {}, afterReset)).status, 200);
  assert.equal((await call(gamePath + "/answer", "POST", { susunan: [0, 1, 2] }, afterReset)).tersusun, true);
  assert.equal((await call(adminPath, "PUT", { ...payload, solutions: [[2, 1, 0]] })).status, 200);
  assert.equal((await call(gamePath + "/start", "POST", {}, afterReset)).tersusun, false);
  assert.equal((await call(adminPath, "DELETE")).status, 200);
  assert.equal((await call(adminPath, "DELETE")).status, 404);
  assert.equal((await call(`/admin/students/${s[0].id}`, "DELETE")).status, 200);
  assert.equal((await call(first + "/start", "POST", {}, afterReset)).status, 200);
  assert.equal((await call(`/admin/students/${r.user.id}`, "DELETE")).status, 200);
  assert.equal((await call("/me", "GET", undefined, afterReset)).status, 401);
  const db = JSON.parse(await readFile(process.env.DATA_FILE, "utf8"));
  assert.ok(db.sessions.every((entry) => entry.user_id !== r.user.id));
  assert.ok(db.progress.every((entry) => entry.question_id !== baru.id && entry.student_id !== r.user.id));

  const attempts = await Promise.all(Array.from({ length: 12 }, () => masuk("siswa", "id-tidak-ada", "salah")));
  assert.equal(attempts.filter((x) => x.status === 401).length, 10);
  assert.equal(attempts.filter((x) => x.status === 429).length, 2);

  const backup = join(dataDir, "legacy.json");
  const local = createStore({ DATA_FILE: backup });
  await mkdir(backup + ".tmp");
  await assert.rejects(local.save("users", [{ id: "failed" }]));
  assert.deepEqual(await local.list("users"), []);
  await rm(backup + ".tmp", { recursive: true });
  await local.save("users", [{ id: "saved" }]);
  assert.deepEqual(await local.list("users"), [{ id: "saved" }]);
  console.log("SEMUA UJI API LULUS (50 soal)");
}
finally {
  server.close();
  server.closeAllConnections();
  await rm(dataDir, { recursive: true, force: true });
}

assert.throws(() => createStore({ SUPABASE_URL: "https://example.test" }), /harus diisi bersama/);
const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
const requests = [];
const rest = createServer((req, res) => {
  const url = new URL(req.url, "http://test");
  requests.push({ headers: req.headers, method: req.method, path: url.pathname, query: url.searchParams });
  res.setHeader("Content-Type", "application/json");
  if (req.method === "GET") {
    // Simulasi batas baris cloud lebih kecil dari limit yang diminta server.
    const cursor = url.searchParams.get("id")?.slice(3) || "";
    res.end(JSON.stringify(rows.filter((row) => row.id > cursor).slice(0, 2)));
  }
  else {
    res.writeHead(409);
    res.end(JSON.stringify({ code: "23505" }));
  }
});
rest.listen(0, "127.0.0.1");
await once(rest, "listening");
try {
  const url = `http://127.0.0.1:${rest.address().port}`;
  const cloud = createStore({ SUPABASE_URL: url, SUPABASE_SERVICE_KEY: "sb_secret_test" });
  assert.deepEqual(await cloud.list("users"), rows);
  assert.equal(requests[0].headers.apikey, "sb_secret_test");
  assert.equal(requests[0].headers.authorization, undefined);
  await assert.rejects(cloud.save("users", [{ id: "c" }]), { message: "23505" });
  const legacy = createStore({ SUPABASE_URL: url, SUPABASE_SERVICE_KEY: "legacy.test.jwt" });
  await legacy.list("users");
  assert.equal(requests.at(-1).headers.authorization, "Bearer legacy.test.jwt");
  console.log("UJI KONTRAK REST SUPABASE LULUS (server tiruan)");
}
finally {
  rest.close();
  rest.closeAllConnections();
}
