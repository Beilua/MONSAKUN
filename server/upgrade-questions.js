// menjalankan pratinjau atau penerapan pembaruan bank soal pada kelas yang dipilih
import { loadEnv } from "./load-env.js";
import { legacyCopyId } from "./data-format.js";
import { createStore } from "./store.js";
import { buatSoal } from "./soal.js";
import { buatSoal as soalSebelumnya } from "./soal-sebelumnya.js";
import { buatSoal as soalLama } from "./soal-lama.js";

const [kelas, flag, ...extra] = process.argv.slice(2);
if (!kelas?.trim() || kelas.startsWith("--") || (flag && flag !== "--apply") || extra.length) {
  console.error("Gunakan npm run upgrade:questions -- <kelas> [--apply]");
  process.exitCode = 1;
} else {
  let store;
  try {
    loadEnv();
    store = createStore();
    if (flag) await store.acquire?.();
    const latest = new Map(buatSoal().map((question) => [question.id, question]));
    const existingIds = new Set((await store.list("questions", { kelas })).map((q) => q.id));
    const older = new Map(soalLama().map((q) => [q.id, q]));
    // menyiapkan revisi soal beserta pembanding versi bawaan agar perubahan guru tetap terlindungi
    const revisions = soalSebelumnya().map((previous) => {
      const originalId = previous.id;
      const copyId = legacyCopyId(kelas, originalId);
      const id = !existingIds.has(originalId) && existingIds.has(copyId) ? copyId : originalId;
      return { previous: [{ ...previous, id }, { ...older.get(originalId), id }], next: { ...latest.get(originalId), id } };
    });
    console.log(JSON.stringify(await store.upgradeQuestionBank(kelas, revisions, Boolean(flag)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await store?.release?.();
  }
}
