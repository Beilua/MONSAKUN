// menguji alur api dengan proses server dan data sementara termasuk simulasi layanan supabase
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFile } from "node:child_process";
import { rmSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createStore } from "../server/store.js";
import { buatSoal } from "../server/soal.js";
import { hitungPoin, isianBenar } from "../server/nilai.js";
import { createApp } from "../server/app.js";
import { createAuth } from "../server/auth.js";
import { readConfig } from "../server/config.js";
const dataDir = await mkdtemp(join(tmpdir(), "monsakun-test-"));
const runNode = promisify(execFile);
Object.assign(process.env, {
  DATA_FILE: join(dataDir, "db.json"), PORT: "0", NODE_ENV: "test",
  SUPABASE_URL: "", SUPABASE_SERVICE_KEY: "", ADMIN_USER: "guru", ADMIN_PASSWORD: "", LOCAL_DEMO: "1",
  KODE_KELAS: "", SESSION_SECRET: "monsakun-test-session-secret-32-bytes", TRUST_PROXY_IPS: "",
  ADMIN_CLASS: "4A", REGISTRATION_CLASS: "",
});

// memeriksa isi bank soal sebelum menggunakannya untuk pengujian permainan
const bank = buatSoal();
assert.equal(bank.length, 50);
for (let l = 1; l <= 5; l++) assert.equal(bank.filter((q) => q.level === l).length, 10);
for (const q of bank) {
  assert.equal(new Set(q.cards).size, q.cards.length, q.id + " kartu kembar");
  assert.ok(q.cards.length <= 7, q.id);
  assert.ok(new Set(q.solutions.map(route => [...route].sort().join())).size >= 2, q.id);
  assert.ok(new Set(q.solutions.flat()).size < q.cards.length, q.id);
}
assert.equal(hitungPoin({ salah: 0, detik: 30, streakSebelumnya: 3, level: 3 }).poin, 198);
assert.deepEqual([0, 1, 2, 3, 7].map((salah) => hitungPoin({ salah, detik: 99, streakSebelumnya: 0, level: 1 }).poin), [100, 80, 60, 40, 40]);
assert.equal(hitungPoin({ salah: 1, detik: 5, streakSebelumnya: 0, level: 1 }).waktu, 0);
assert.deepEqual([49.999, 50, 50.001].map((detik) =>
  hitungPoin({ salah: 0, detik, streakSebelumnya: 0, level: 1 }).waktu), [10, 0, 0]);
assert.ok(isianBenar(" 1/7,3/7 ; 4/7, 6/7", ["1/7, 3/7, 4/7, 6/7"]));
assert.ok(!isianBenar("3/7, 1/7, 4/7, 6/7", ["1/7, 3/7, 4/7, 6/7"]));
assert.ok(isianBenar("9/24", ["antara:1/3:1/2"]) && !isianBenar("1/2", ["antara:1/3:1/2"]));
assert.ok(isianBenar("1/2 kg", ["1/2"]) && !isianBenar("2/4", ["1/2"]));
assert.ok(!isianBenar("1.2", ["12"]));
assert.ok(!isianBenar("1/7 dan bukan 3/7", ["1/7, 3/7"]));
assert.ok(!isianBenar("1/2", ["antara:salah:2/3"]));
const contoh = (t) => (t.startsWith("antara:") ? "5/12" : t);

// memastikan pemuatan modul server tidak langsung menjalankan layanan
const importOnly = await runNode(process.execPath, ["--input-type=module", "-e",
  'await import("./server/index.js");'], {
  env: { ...process.env, PORT: "invalid" }, timeout: 3_000,
});
assert.equal(importOnly.stdout, "");
assert.equal(importOnly.stderr, "");

// menyiapkan aset sementara untuk memeriksa respons berkas statis
const assets = join(dataDir, "assets");
await mkdir(assets);
await copyFile("client/public/audio/mixkit-select-click-1109.wav", join(assets, "sound.wav"));
const assetStore = createStore({ DATA_FILE: join(dataDir, "static-unused.json") });
const staticServer = createApp({ store: assetStore, auth: createAuth(assetStore, readConfig()), dist: assets });
assert.equal(staticServer.listening, false);
staticServer.listen(0, "127.0.0.1");
await once(staticServer, "listening");
try {
  const url = `http://127.0.0.1:${staticServer.address().port}/sound.wav`;
  const get = await fetch(url);
  assert.equal(get.status, 200);
  assert.equal(get.headers.get("content-type"), "audio/wav");
  assert.equal(Buffer.from(await get.arrayBuffer()).subarray(0, 4).toString(), "RIFF");
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "audio/wav");
  assert.equal((await head.arrayBuffer()).byteLength, 0);
}
finally {
  staticServer.close();
  staticServer.closeAllConnections();
}

const { startServer } = await import("../server/startup.js");
const server = await startServer();
try {
  if (!server.listening) {
    await once(server, "listening");
  }
  assert.equal(server.address().address, "127.0.0.1");
  const base = `http://127.0.0.1:${server.address().port}`;
  const start = (options) => runNode(process.execPath, ["server/index.js"], {
    env: { ...process.env, ...options },
    timeout: 5_000,
  });
  await assert.rejects(start({}), { stderr: /Data lokal sedang dikunci/ });
  await assert.rejects(start({ LOCAL_DEMO: "", DATA_FILE: join(dataDir, "no-demo.json") }), {
    stderr: /Isi ADMIN_PASSWORD sebelum membuat akun guru/,
  });
  await assert.rejects(start({ LOCAL_DEMO: "", ADMIN_PASSWORD: "guru123" }), {
    stderr: /ADMIN_PASSWORD harus 12 sampai 256 karakter/,
  });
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
  // memeriksa penanganan metode dan isi permintaan yang tidak sesuai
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
  assert.equal((await masuk("siswa", "000123", "siswa123")).status, 401);
  assert.equal((await masuk("siswa", "Siswa Contoh", "salah")).status, 401);
  assert.equal((await masuk("siswa", "Siswa Contoh", "siswa123")).status, 200);
  assert.equal((await call("/admin/students")).status, 403);
  assert.equal((await call("/levels/2/questions")).status, 403);
  assert.equal((await call("/levels/0x1/questions")).status, 404);
  const first = `/questions/${bank[0].id}`;
  assert.equal((await call(first + "/answer", "POST", { susunan: bank[0].solutions[0] })).status, 409);
  assert.equal((await call("/me", "PUT", { hobi: {}, karakter: 8 })).status, 400);
  assert.equal((await call("/me", "PUT", { karakter: 8 })).status, 400);
  const initialRewards = await call("/rewards");
  assert.deepEqual(initialRewards.owned, [1]);
  assert.equal(initialRewards.balance, 0);
  assert.equal((await call("/rewards/claim", "POST", { id: "first-questions" })).status, 409);
  assert.equal((await call("/rewards/characters", "POST", { karakter: 4 })).status, 409);
  assert.equal((await call("/me", "PUT", { karakter: 4 })).status, 403);
  // menguji pemilihan teman dan pelaporan status pendamping
  const choosePet = (id, revision) => call("/companion", "PUT", { id, revision });
  assert.deepEqual((await call("/levels")).companion, { id: null, revision: 0, switches: 0 });
  assert.equal((await choosePet("owl", 0)).status, 400);
  assert.equal((await choosePet("cat", 0)).companion.id, "cat");
  assert.equal((await choosePet("chicken", 1)).status, 409);
  const freshBoard = await call("/leaderboard");
  assert.deepEqual(freshBoard.me, { peringkat: 1, selesai: 0, skor: 0, rata: 0 });
  assert.deepEqual(freshBoard.ranking.map(({ peringkat, rata, saya }) => ({ peringkat, rata, saya })),
    [{ peringkat: 1, rata: 0, saya: true }]);
  const lv1 = (await call("/levels/1/questions")).questions;
  assert.ok(!["solutions", "jawaban", "terima"].some((k) => k in lv1[0]), "kunci bocor");

  // menguji daftar survei awal dan pengisian beberapa survei lebih dini
  const surveysAtStart = await call("/surveys");
  assert.equal(surveysAtStart.early.id, "early");
  const checkpoints = ["5", "10", "15", "20", "25", "30", "35", "40", "45", "final"];
  assert.deepEqual(surveysAtStart.remaining.map(({ id }) => id), ["early", ...checkpoints]);
  assert.equal((await call("/surveys/50", "POST", { answer: 1 })).status, 409);
  const answeredAhead = ["15", "final"];
  for (const id of answeredAhead) {
    const saved = await call(`/surveys/${id}`, "POST", { answer: 1 });
    assert.equal(saved.status, 200);
    assert.ok(saved.remaining.every((survey) => survey.id !== id));
  }
  assert.equal((await call("/surveys/early", "POST", { answer: 1 })).earlyAnswered, true);
  assert.equal((await call("/admin/surveys")).status, 403);

  // menuntaskan lima puluh soal sambil memeriksa penilaian dan pemicu survei
  let total = 0;
  for (const [n, q] of bank.entries()) {
    const url = `/questions/${q.id}`;
    const started = await call(url + "/start", "POST", {});
    assert.equal(started.status, 200, q.id);
    assert.deepEqual(started.question.pilihan, q.pilihan);
    assert.equal(started.question.umpan_balik, undefined);
    if (n === 0) {
      assert.equal((await call(url + "/answer", "POST", { isian: "1/4" })).status, 409);
      const salah = await call(url + "/answer", "POST", { susunan: [q.cards.findIndex((_, i) => !q.solutions.flat().includes(i)), ...q.solutions[0].slice(1)] });
      assert.equal(salah.salah, 1);
    }
    for (const susunan of q.solutions) {
      assert.equal((await call(url + "/answer", "POST", { susunan })).tersusun, true, q.id);
    }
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
    assert.equal(r.pesan, q.umpan_balik);
    if (n === 0) assert.equal(r.poin, 80);
    if (n === 1) assert.equal(r.poin, 110);
    if (n === 4) assert.equal(r.poin, 132);
    total += r.poin;
    const checkpoint = n === 49 ? "final" : String(n + 1);
    if ((n + 1) % 5 === 0 && !answeredAhead.includes(checkpoint)) {
      assert.equal(r.survey.id, checkpoint);
      assert.equal((await call("/surveys")).required.id, checkpoint);
      if (bank[n + 1]) {
        const next = `/questions/${bank[n + 1].id}`;
        const blocked = await call(next + "/start", "POST", {});
        assert.equal(blocked.status, 409);
        assert.equal(blocked.survey.id, checkpoint);
        assert.equal((await call(next + "/answer", "POST", { isian: "1" })).status, 409);
      }
      assert.equal((await answer()).poin, 0);
      assert.equal((await call(`/surveys/${checkpoint}`, "POST", { answer: -1 })).status, 400);
      const retries = await Promise.all([1, 1].map((answer) =>
        call(`/surveys/${checkpoint}`, "POST", { answer })));
      assert.ok(retries.every((result) => result.status === 200 && result.required === null));
      assert.deepEqual(retries[0].remaining.map(({ id }) => id),
        checkpoints.slice((n + 1) / 5).filter((id) => !answeredAhead.includes(id)));
    } else {
      assert.equal(r.survey, null);
    }
    if (n === 18) {
      const board = await call("/leaderboard");
      assert.equal(board.ranking[0].saya, true);
      assert.equal(board.me.peringkat, 1);
      assert.equal(board.me.selesai, 19);
    }
  }
  assert.deepEqual((await call("/surveys")).remaining, []);
  assert.equal((await call(`/questions/${bank[0].id}/answer`, "POST", { isian: "1/4" })).poin, 0);
  // memeriksa hasil peringkat setelah seluruh bank soal selesai
  const { ranking: [r1], me } = await call("/leaderboard");
  assert.equal(r1.peringkat, 1); assert.equal(me.skor, total); assert.equal(r1.rata, Math.round((total / 50) * 10) / 10);
  assert.deepEqual(Object.keys(r1).sort(), ["karakter", "layak", "nama", "peringkat", "rata", "saya"]);
  assert.equal((await call("/levels")).levels[0].bintang, 3);
  const allRewards = await call("/rewards");
  assert.equal(allRewards.missions.length, 5);
  assert.ok(allRewards.missions.every(mission => mission.complete));
  const claim = id => call("/rewards/claim", "POST", { id });
  const buy = karakter => call("/rewards/characters", "POST", { karakter });
  const firstClaim = await Promise.all([claim("first-questions"), claim("first-questions")]);
  assert.ok(firstClaim.every(result => result.balance === 10));
  const firstPurchase = await Promise.all([buy(4), buy(4)]);
  assert.ok(firstPurchase.every(result => result.balance === 0 && result.owned.includes(4)));
  for (const mission of allRewards.missions.slice(1)) await claim(mission.id);
  assert.equal((await call("/rewards")).balance, 60);
  for (const character of [0, 2, 3, 5, 6, 7]) await buy(character);
  const spent = await call("/rewards");
  assert.equal(spent.balance, 0);
  assert.equal(new Set(spent.owned).size, 8);
  assert.equal((await call("/me", "PUT", { hobi: "membaca", karakter: 4 })).user.hobi, "membaca");

  const earned = (await call("/levels")).companion.switches;
  assert.ok(earned >= 3);
  const switches = await Promise.all([choosePet("hamster", 1), choosePet("hamster", 1)]);
  assert.ok(switches.every((r) => r.companion.switches === earned - 1));
  assert.equal((await choosePet("chicken", 1)).status, 409);
  await call("/auth/logout", "POST", {});
  await masuk("siswa", "Siswa Contoh", "siswa123");
  assert.deepEqual((await call("/levels")).companion, { id: "hamster", revision: 2, switches: earned - 1 });
  assert.equal((await call("/me")).user.karakter, 4);
  assert.equal((await call("/rewards")).owned.length, 8);

  const veteranCookie = cookie;
  // menguji pendaftaran siswa termasuk pendaftaran bersamaan dengan nama sama
  const reg = (o) => call("/auth/register", "POST", { nama: "Sari Dewi", password: "rahasia1", ...o });
  assert.equal((await reg({ password: "123" })).status, 400);
  const r = await reg({ role: "guru" });
  assert.equal(r.user.role, "siswa"); assert.ok(!("password" in r.user));
  assert.equal((await reg({})).status, 409);
  const registrations = await Promise.all([reg({ nama: "Daftar Bersama" }), reg({ nama: "Daftar Bersama" })]);
  assert.deepEqual(registrations.map((entry) => entry.status).sort(), [200, 409]);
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
  const { surveys } = await call("/admin/surveys");
  assert.equal(surveys.length, 11);
  assert.equal(surveys.find((survey) => survey.id === "5").counts[1], 1);
  assert.equal(surveys.find((survey) => survey.id === "final").counts[1], 1);
  assert.ok(surveys.every((survey) => survey.counts.reduce((sum, count) => sum + count, 0) === 1));
  assert.equal((await call(`/admin/students/${r.user.id}`, "PUT", {
    nama: "Sari Dewi", password: "sandi-baru",
  })).status, 200);
  assert.equal((await call("/me", "GET", undefined, beforeReset)).status, 401);
  assert.equal((await masuk("siswa", "Sari Dewi", "rahasia1")).status, 401);
  assert.equal((await masuk("siswa", "Sari Dewi", "sandi-baru")).status, 200);
  const afterReset = cookie;
  cookie = teacherCookie;
  assert.equal((await call("/admin/students", "POST", { nama: "Budi", kelas: "4A", password: "rahasia1" })).status, 200);
  assert.equal((await call("/admin/students", "POST", { nama: "Budi", password: "rahasia1" })).status, 409);
  const s = (await call("/admin/students?search=budi")).students;
  assert.equal(s.length, 1); assert.ok(!("password" in s[0])); assert.ok(!("username" in s[0]));
  // menyiapkan data untuk pengujian penerbitan dan benturan nomor soal
  const payload = {
    level: "1", nomor: "11", model: "m", jawaban: "2", terima: ["2"], cards: ["a", "b", "c"], solutions: [[0, 1, 2]],
  };
  assert.equal((await call("/admin/questions", "POST", { ...payload, level: true })).status, 400);
  assert.equal((await call("/admin/questions", "POST", { ...payload, terima: ["antara:1/0:2/3"] })).status, 400);
  const created = await Promise.all([call("/admin/questions", "POST", payload), call("/admin/questions", "POST", payload)]);
  assert.deepEqual(created.map((x) => x.status).sort(), [200, 409]);
  const baru = created.find((x) => x.status === 200).question;
  const levelOneBank = await call("/admin/questions?level=1&page=1&limit=1");
  assert.equal(levelOneBank.nextNumber, 12);
  assert.equal((await call("/levels/2/questions", "GET", undefined, veteranCookie)).status, 200);
  assert.equal((await call("/levels/2/questions", "GET", undefined, afterReset)).status, 403);
  const veteranLevels = (await call("/levels", "GET", undefined, veteranCookie)).levels;
  assert.deepEqual([veteranLevels[0].done, veteranLevels[0].total, veteranLevels[1].terbuka], [10, 11, true]);
  const gamePath = `/questions/${baru.id}`;
  const adminPath = `/admin/questions/${baru.id}`;
  assert.equal((await call(gamePath + "/start", "POST", {}, afterReset)).status, 200);
  assert.equal((await call(gamePath + "/answer", "POST", { susunan: [0, 1, 2] }, afterReset)).tersusun, true);
  assert.equal((await call(adminPath, "PUT", { ...payload, jawaban: "3", terima: ["3"], solutions: [[2, 1, 0]] })).status, 200);
  assert.equal((await call(gamePath + "/start", "POST", {}, afterReset)).tersusun, true);
  assert.equal((await call(gamePath + "/answer", "POST", { isian: "2" }, afterReset)).hasil, "2");
  const beforeArchive = (await call("/leaderboard", "GET", undefined, afterReset)).me;
  assert.equal((await call(adminPath, "DELETE")).status, 200);
  assert.equal((await call(adminPath, "DELETE")).status, 404);
  assert.deepEqual((await call("/leaderboard", "GET", undefined, afterReset)).me, beforeArchive);
  assert.equal((await call(gamePath + "/start", "POST", {}, afterReset)).hasil, "2");
  assert.ok(!(await call("/levels/1/questions", "GET", undefined, afterReset)).questions.some((q) => q.id === baru.id));

  // menguji pilihan ganda serta salinan soal setelah guru menyunting jawaban
  const pilihan = { ...payload, pilihan: ["2", "3", "4"], umpan_balik: "Dua adalah jawaban awal." };
  assert.equal((await call("/admin/questions", "POST", { ...pilihan, pilihan: ["2", "3"] })).status, 400);
  assert.equal((await call("/admin/questions", "POST", { ...pilihan, pilihan: ["2", " 2 ", "4"] })).status, 400);
  assert.equal((await call("/admin/questions", "POST", { ...pilihan, jawaban: "5" })).status, 400);
  const multiple = await call("/admin/questions", "POST", pilihan);
  assert.equal(multiple.status, 200);
  const multipleGame = `/questions/${multiple.question.id}`;
  const multipleAdmin = `/admin/questions/${multiple.question.id}`;
  assert.deepEqual((await call(multipleGame + "/start", "POST", {}, afterReset)).question.pilihan, pilihan.pilihan);
  const edited = { ...pilihan, pilihan: ["7", "8", "9"], jawaban: "8", umpan_balik: "Delapan adalah jawaban baru." };
  const saved = await call(multipleAdmin, "PUT", edited);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.question.terima, ["8"]);
  assert.equal((await call(multipleGame + "/answer", "POST", { susunan: [0, 1, 2] }, afterReset)).tersusun, true);
  assert.equal((await call(multipleGame + "/answer", "POST", { isian: "2" }, afterReset)).pesan, pilihan.umpan_balik);
  assert.equal((await masuk("siswa", "Budi", "rahasia1")).status, 200);
  const choiceStudentCookie = cookie;
  cookie = teacherCookie;
  const startedEdited = await call(multipleGame + "/start", "POST", {}, choiceStudentCookie);
  assert.deepEqual(startedEdited.question.pilihan, edited.pilihan);
  assert.equal(startedEdited.question.umpan_balik, undefined);
  assert.equal((await call(multipleGame + "/answer", "POST", { susunan: [0, 1, 2] }, choiceStudentCookie)).tersusun, true);
  assert.equal((await call(multipleGame + "/answer", "POST", { isian: "7" }, choiceStudentCookie)).benar, false);
  assert.equal((await call(multipleGame + "/answer", "POST", { isian: "8" }, choiceStudentCookie)).pesan, edited.umpan_balik);
  const cleared = await call(multipleAdmin, "PUT", { ...payload, pilihan: null, umpan_balik: "" });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.question.pilihan, null);
  assert.equal(cleared.question.umpan_balik, null);
  assert.equal((await call(multipleAdmin, "DELETE")).status, 200);

  assert.equal((await call(`/admin/students/${s[0].id}`, "DELETE")).status, 200);
  assert.equal((await call(first + "/start", "POST", {}, afterReset)).status, 200);
  assert.equal((await call(`/admin/students/${r.user.id}`, "DELETE")).status, 200);
  assert.equal((await call("/me", "GET", undefined, afterReset)).status, 401);
  const db = JSON.parse(await readFile(process.env.DATA_FILE, "utf8"));
  assert.ok(db.sessions.every((entry) => entry.user_id !== r.user.id));
  assert.ok(db.progress.every((entry) => entry.question_id !== baru.id && entry.student_id !== r.user.id));

  // mengubah data uji agar menyerupai versi sebelum pemisahan kelas dan salinan soal
  const legacyClasses = structuredClone(db);
  const legacyStudent = legacyClasses.users.find((u) => u.role === "siswa");
  delete legacyStudent.mascot;
  delete legacyStudent.mascot_revision;
  delete legacyStudent.mascot_stars;
  legacyStudent.kelas = "4B";
  for (const q of legacyClasses.questions) delete q.kelas;
  for (const p of legacyClasses.progress) delete p.snapshot;
  const legacyClassesPath = join(dataDir, "legacy-classes.json");
  await writeFile(legacyClassesPath, JSON.stringify(legacyClasses));
  const legacyStore = createStore({ DATA_FILE: legacyClassesPath });
  const legacyGame = await legacyStore.gameState(legacyStudent, 1);
  assert.equal(legacyGame.questions.length, 10);
  assert.equal(legacyGame.levels.find((level) => level.level === 1).done, 10);
  const [migratedStudent] = await legacyStore.list("users", { id: legacyStudent.id });
  assert.equal(migratedStudent.mascot_stars[0], 3);
  assert.equal(migratedStudent.mascot_revision, 0);
  const legacyQuestion = legacyGame.questions[0];
  assert.match(legacyQuestion.id, /^legacy-/);
  const migratedAttempt = legacyGame.progress.find((p) => p.question_id === legacyQuestion.id);
  assert.equal(migratedAttempt.snapshot.kelas, "4B");
  assert.equal(migratedAttempt.snapshot.id, legacyQuestion.id);
  assert.equal((await legacyStore.studentStats("4B", { offset: 0, limit: 50, studentId: legacyStudent.id })).me.skor, total);
  assert.equal((await legacyStore.list("questions", { id: "L1-1" }))[0].kelas, "4A");

  const migrated = join(dataDir, "migrated.json");
  await copyFile(process.env.DATA_FILE, migrated);
  await assert.rejects(start({ LOCAL_DEMO: "", DATA_FILE: migrated }), {
    stderr: /Akun guru masih memakai sandi demo/,
  });
  // menguji proses mulai server dengan konfigurasi di luar mode demo
  const secureStartup = (dataFile, oldCookie = "") => runNode(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { startServer } from "./server/startup.js";
    const server = await startServer();
    try {
      const base = "http://127.0.0.1:" + server.address().port + "/api";
      const login = (password, forwarded) => fetch(base + "/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": forwarded },
        body: JSON.stringify({ id: "guru", role: "guru", password }),
      });
      if (!process.env.OLD_COOKIE) {
        const guesses = await Promise.all(Array.from({ length: 11 }, (_, i) =>
          login("wrong", "192.0.2." + (100 + i) + ", 192.0.2.1, 127.0.0.2")));
        assert.equal(guesses.filter((result) => result.status === 401).length, 10);
        const blocked = guesses.find((result) => result.status === 429);
        assert.ok(Number(blocked.headers.get("retry-after")) > 0);
      }
      assert.equal((await login("guru123", "192.0.2.2")).status, 401);
      assert.equal((await login(process.env.ADMIN_PASSWORD, "192.0.2.2")).status, 200);
      if (process.env.OLD_COOKIE) {
        const session = await fetch(base + "/me", { headers: { cookie: process.env.OLD_COOKIE } });
        assert.equal(session.status, 401);
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  `], {
    env: {
      ...process.env, DATA_FILE: dataFile, LOCAL_DEMO: "", ADMIN_PASSWORD: "sandi-guru-baru-untuk-uji",
      OLD_COOKIE: oldCookie, TRUST_PROXY_IPS: "127.0.0.1,127.0.0.2",
    },
    timeout: 5_000,
  });
  const fresh = join(dataDir, "secure.json");
  await secureStartup(fresh);
  assert.deepEqual(JSON.parse(await readFile(fresh, "utf8")).users.map((user) => user.role), ["guru"]);
  await secureStartup(migrated, teacherCookie);
  assert.deepEqual(JSON.parse(await readFile(migrated, "utf8")).progress, db.progress);
  const invalidLegacy = join(dataDir, "legacy-invalid.json");
  const invalid = structuredClone(db);
  invalid.questions[0].solutions = [];
  await writeFile(invalidLegacy, JSON.stringify(invalid));
  await assert.rejects(start({ DATA_FILE: invalidLegacy }), { stderr: /Soal lama tidak valid: L1-1/ });
  assert.deepEqual(JSON.parse(await readFile(invalidLegacy, "utf8")), invalid);

  // menyiapkan dua kelas untuk memeriksa pemisahan akses dan data
  const multiClass = join(dataDir, "multi-class.json");
  const fixture = structuredClone(db);
  const sourceTeacher = fixture.users.find((u) => u.role === "guru");
  fixture.users.push({ ...sourceTeacher, id: "guru-b", username: "guru-b", kelas: "4B" });
  await writeFile(multiClass, JSON.stringify(fixture));
  await runNode(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { startServer } from "./server/startup.js";
    const server = await startServer();
    const base = "http://127.0.0.1:" + server.address().port + "/api";
    const api = (path, method = "GET", body, cookie = "") => fetch(base + path, {
      method, headers: { "Content-Type": "application/json", cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    try {
      const login = await api("/auth/login", "POST", { id: "guru-b", role: "guru", password: "guru123" });
      const teacher = login.headers.get("set-cookie").split(";")[0];
      assert.deepEqual((await (await api("/admin/students", "GET", undefined, teacher)).json()).students, []);
      assert.deepEqual((await (await api("/admin/surveys", "GET", undefined, teacher)).json()).surveys, []);
      assert.deepEqual((await (await api("/admin/questions", "GET", undefined, teacher)).json()).questions, []);
      const student = { nama: "Luar", password: "siswa-baru" };
      assert.equal((await api("/admin/students", "POST", { ...student, kelas: "4A" }, teacher)).status, 403);
      assert.equal((await api("/admin/students/" + process.env.FOREIGN_STUDENT, "DELETE", undefined, teacher)).status, 404);
      assert.equal((await api("/admin/questions/L1-1", "DELETE", undefined, teacher)).status, 404);
      const signup = await api("/auth/register", "POST", { nama: "Pendaftar B", password: "siswa-baru", kelas: "4A" });
      assert.equal((await signup.json()).user.kelas, "4B");
      const studentCookie = signup.headers.get("set-cookie").split(";")[0];
      const board = await (await api("/leaderboard", "GET", undefined, studentCookie)).json();
      assert.equal(board.ranking.length, ${fixture.users.filter((u) => u.role === "siswa").length + 1});
      const own = board.ranking.find((entry) => entry.saya);
      assert.equal(own.nama, "Pendaftar B");
      assert.equal(own.rata, 0);
      assert.equal(board.me.peringkat, own.peringkat);
      assert.equal(board.me.selesai, 0);
      assert.equal((await api("/questions/L1-1/start", "POST", {}, studentCookie)).status, 404);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  `], {
    env: { ...process.env, DATA_FILE: multiClass, REGISTRATION_CLASS: "4B",
      FOREIGN_STUDENT: fixture.users.find((u) => u.role === "siswa").id },
    timeout: 5_000,
  });

  const attempts = await Promise.all(Array.from({ length: 12 }, (_, i) => raw(
    "/auth/login", JSON.stringify({ role: "siswa", id: "id-tidak-ada", password: "salah" }),
    { "Content-Type": "application/json", "X-Forwarded-For": `192.0.2.${i + 1}` },
  )));
  assert.equal(attempts.filter((x) => x.status === 401).length, 10);
  assert.equal(attempts.filter((x) => x.status === 429 && Number(x.headers.get("retry-after")) > 0).length, 2);

  // menguji pemulihan antrean penyimpanan setelah penulisan gagal
  const backup = join(dataDir, "legacy.json");
  const local = createStore({ DATA_FILE: backup });
  await mkdir(backup + ".tmp");
  await assert.rejects(local.save("users", [{ id: "failed" }]));
  assert.deepEqual(await local.list("users"), []);
  await rm(backup + ".tmp", { recursive: true });
  await local.save("users", [{ id: "saved" }]);
  assert.deepEqual(await local.list("users"), [{ id: "saved" }]);

  const student = { id: "student", role: "siswa", password: "before-reset", kelas: "4A" };
  const one = { id: "one", kelas: "4A" };
  const two = { id: "two", kelas: "4A" };
  const firstProgress = { id: "old-id", student_id: student.id, question_id: "one", wrong: 1, snapshot: one };
  const secondProgress = { id: "other-id", student_id: student.id, question_id: "two", wrong: 0, snapshot: two };
  await local.save("users", [student]);
  await local.save("questions", [one, two]);
  const firstCommit = local.saveProgress(student, firstProgress, "v1");
  const staleCommit = local.saveProgress(student, secondProgress, "v2");
  assert.deepEqual(await Promise.all([firstCommit, staleCommit]), [true, false]);
  assert.equal(await local.saveProgress({ ...student, progress_version: "v1" }, secondProgress, "v2"), true);
  await local.updateUser({ id: student.id }, { password: "after-reset" });
  const updated = await local.updateUser({ id: student.id }, { nama: "Nama baru" });
  assert.equal(updated.password, "after-reset");
  assert.equal(updated.progress_version, "v2");
  assert.equal(await local.saveProgress({ ...student, progress_version: "v2" }, firstProgress, "v3"), false);
  assert.deepEqual(await local.list("progress"), [firstProgress, secondProgress]);
  await local.remove("users", { id: student.id });
  assert.equal(await local.updateUser({ id: student.id }, { nama: "Tidak boleh dibuat ulang" }), null);
  const newStudent = { ...student, username: "student" };
  const firstSession = { id: "registered-session", user_id: student.id };
  await local.registerStudent(newStudent, firstSession);
  const anotherStudent = { ...newStudent, id: "another-student", username: "another-student", nama: "Siswa lain" };
  await assert.rejects(local.registerStudent(anotherStudent, firstSession), { message: "23505" });
  assert.deepEqual(await local.list("users", { id: anotherStudent.id }), []);
  await local.registerStudent(anotherStudent, { id: "another-session" });
  assert.equal((await local.list("sessions", { id: "another-session" }))[0].user_id, anotherStudent.id);
  console.log("SEMUA UJI API LULUS (50 soal)");
}
finally {
  server.close();
  server.closeAllConnections();
  process.once("exit", () => rmSync(dataDir, { recursive: true, force: true }));
}

assert.throws(() => createStore({ SUPABASE_URL: "https://example.test" }), /harus diisi bersama/);
const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
const requests = [];
const blockedRegistration = Promise.withResolvers();
const releaseRegistration = Promise.withResolvers();
const releaseReadiness = Promise.withResolvers();
let readinessChecks = 0;
// menyimulasikan layanan rest supabase untuk pengujian adaptor dan kesiapan server
const rest = createServer(async (req, res) => {
  const url = new URL(req.url, "http://test");
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
    requests.push({ headers: req.headers, method: req.method, path: url.pathname, query: url.searchParams, body });
  if (url.pathname === "/wait-for-register") {
    await blockedRegistration.promise;
    res.end();
    return;
  }
  if (url.pathname === "/release-readiness") {
    releaseReadiness.resolve();
    res.end();
    return;
  }
  if (req.headers.apikey === "sb_secret_queue_test") {
    if (req.method === "DELETE") {
      res.end();
    }
    else if (url.pathname.endsWith("/users")) {
      res.end(JSON.stringify(url.searchParams.has("nama") || url.searchParams.has("username") || url.searchParams.has("id")
        ? [] : [{ id: "teacher", role: "guru", username: "guru" }]));
    }
    else if (url.pathname.endsWith("/questions")) {
      res.end(JSON.stringify([{ id: "q" }]));
    }
    else if (url.pathname.endsWith("/rpc/monsakun_ready")) {
      if (++readinessChecks === 1) {
        await releaseReadiness.promise;
        res.statusCode = 503;
        res.end();
      }
      else {
        res.end("true");
      }
    }
    else if (url.pathname.endsWith("/rpc/take_rate_limits")) {
      res.end(JSON.stringify({ retry_after: 0, count: 1 }));
    }
    else if (url.pathname.endsWith("/rpc/register_student")) {
      if (body.student_row.nama === "Simpan Lambat") {
        blockedRegistration.resolve();
        await releaseRegistration.promise;
        res.statusCode = 503;
      }
      else {
        releaseRegistration.resolve();
      }
      res.end();
    }
    else {
      res.statusCode = 404;
      res.end();
    }
    return;
  }
  res.setHeader("Content-Type", "application/json");
  if (req.method === "GET") {
    // menyimulasikan batas baris cloud yang lebih kecil dari batas yang diminta server
    const cursor = url.searchParams.get("id")?.slice(3) || "";
    res.end(JSON.stringify(rows.filter((row) => row.id > cursor).slice(0, 2)));
  }
    else if (req.method === "PATCH") {
      res.end(JSON.stringify([{ id: "a", password: "new-hash", ...body }]));
    }
    else if (url.pathname.endsWith("/rpc/save_progress")) {
      res.end(JSON.stringify(body.expected_version === null));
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
  const changes = { nama: "Nama baru" };
  assert.deepEqual(await cloud.updateUser({ id: "a", role: "siswa" }, changes), {
    id: "a", password: "new-hash", ...changes,
  });
  assert.deepEqual(requests.at(-1).body, changes);
  assert.equal(requests.at(-1).query.get("id"), "eq.a");
  const progress = { id: "a_q", student_id: "a", question_id: "q" };
  assert.equal(await cloud.saveProgress({ password: "new-hash" }, progress, "new-version"), true);
  assert.deepEqual(requests.at(-1).body, {
    expected_password: "new-hash", expected_version: null, next_version: "new-version", progress_row: progress,
  });
  assert.equal(await cloud.saveProgress({ password: "new-hash", progress_version: "old-version" }, progress, "new-version"), false);
  const legacy = createStore({ SUPABASE_URL: url, SUPABASE_SERVICE_KEY: "legacy.test.jwt" });
  await legacy.list("users");
  assert.equal(requests.at(-1).headers.authorization, "Bearer legacy.test.jwt");
  await runNode(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { startServer } from "./server/startup.js";
    const server = await startServer();
    try {
      const base = "http://127.0.0.1:" + server.address().port + "/api";
      const origin = new URL(base).origin;
      assert.equal((await fetch(origin + "/healthz")).status, 200);
      assert.equal((await fetch(origin + "/readyz")).status, 503);
      assert.equal((await fetch(base + "/auth/config")).status, 503);
      await fetch(process.env.SUPABASE_URL + "/release-readiness");
      const deadline = Date.now() + 3000;
      while ((await fetch(origin + "/readyz")).status !== 200) {
        assert.ok(Date.now() < deadline, "Cloud did not recover");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const register = (nama) => fetch(base + "/auth/register", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, password: "sandi-siswa", kode: "uji" }),
      });
      const waiting = register("Simpan Lambat");
      await fetch(process.env.SUPABASE_URL + "/wait-for-register");
      const independent = await register("Simpan Cepat");
      assert.equal(independent.status, 200);
      assert.ok(independent.headers.has("set-cookie"));
      const failed = await waiting;
      assert.equal(failed.status, 503);
      assert.equal(failed.headers.has("set-cookie"), false);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  `], {
    env: { ...process.env, SUPABASE_URL: url, SUPABASE_SERVICE_KEY: "sb_secret_queue_test", KODE_KELAS: "uji" },
    timeout: 5_000,
  });
  const signups = requests.filter((request) => request.path.endsWith("/rpc/register_student"));
  assert.equal(signups.length, 2);
  assert.ok(signups.every(({ body }) => body.session_row.user_id === body.student_row.id));
  console.log("UJI KONTRAK REST SUPABASE LULUS (server tiruan)");
}
finally {
  releaseRegistration.resolve();
  releaseReadiness.resolve();
  rest.close();
  rest.closeAllConnections();
}
