# MONSAKUN · Migrasi Supabase untuk maskot siswa

**Status** — Migrasi selesai dan terverifikasi di Supabase `monsakun/main` pada 19 Desember 2026. Semua 10 butir selesai.

## 1. Periksa proyek tujuan

- [x] Pastikan proyek Supabase sesuai dengan layanan yang akan diperbarui. Ikuti [petunjuk konfigurasi](README.md#2-simpan-data-di-cloud-supabase). Simpan kunci layanan hanya di lingkungan server.
- [x] Jalankan pemeriksaan berikut di SQL Editor. Cocokkan hasil dengan tiga kolom dan dua trigger di bawah.

```sql
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'users'
  and column_name in ('mascot', 'mascot_revision', 'mascot_stars');

select tgrelid::regclass as tabel, tgname, tgenabled
from pg_trigger
where tgrelid in ('public.progress'::regclass, 'public.questions'::regclass)
  and tgname in ('mascot_problem_credit', 'mascot_level_credit');
```

Kolom yang diharapkan adalah `mascot` (text), `mascot_revision` (integer, awal 0), dan `mascot_stars` (integer[], awal lima nol). Trigger `mascot_problem_credit` pada progress dan `mascot_level_credit` pada questions harus aktif. Periksa juga fungsi `public.credit_mascot_stars(text,text)` dan pengisian bintang siswa lama.

## 2. Terapkan migrasi bila diperlukan

- [x] Jika skema dan pengisian data sudah sesuai, lanjut ke verifikasi. Jika perlu migrasi, pastikan tersedia cadangan dan hentikan instance server lama sebelum menjalankan seluruh [supabase.sql](supabase.sql) dalam SQL Editor.
- [x] Jika transaksi gagal, catat pesan PostgreSQL dan periksa baris yang disebut. Selesaikan penyebabnya sebelum mencoba lagi. Hindari menghapus progres siswa untuk mengatasi konflik.
- [x] Ulangi pemeriksaan skema. Jalankan `npm run check:supabase` dari lingkungan server. Perintah ini memeriksa koneksi dan akses empat tabel. Kolom dan trigger maskot perlu diperiksa secara terpisah.
- [x] Jalankan versi aplikasi yang sesuai. Pastikan log menunjukkan `cloud (Supabase)` dan `GET /readyz` menghasilkan HTTP 200.

## 3. Uji lewat aplikasi dengan akun uji

- [x] Siswa baru dapat membuka latihan tanpa maskot, memilih hewan pertama gratis, lalu tetap memakai hewan itu saat saldo nol.
- [x] Gunakan akun uji dengan lima bintang lama dan tanpa riwayat pergantian. Pilih Kucing, lalu ganti ke Hamster. Keluar dan masuk kembali. Harus terlihat Hamster, empat kesempatan tersisa, lima bintang level, dan avatar semula.
- [x] Pastikan klik ganda hanya memakai satu kesempatan. Bintang baru menambah saldo satu per bintang. Memuat ulang atau mengulang soal yang sudah selesai tidak menambah saldo.
- [x] Catat lingkungan, versi aplikasi, hasil pemeriksaan, dan kendala di bawah ini. Gunakan data uji dan hilangkan rahasia serta identitas siswa dari bukti.

Rujukan kode — [perhitungan saldo](shared/companions.js), [API pilihan maskot](server/game.js), [pemeriksaan koneksi](server/check-supabase.js).

## Hasil verifikasi

- **Lingkungan** — Server lokal Node.js v26.15.1, versi kerja berbasis `606383f` dengan perubahan lokal, terhubung ke Supabase `monsakun/main`. Kunci layanan tetap di server. Git mengabaikan `.env` dan direktori `data/`.
- **Sebelum migrasi** — SQL Editor menunjukkan ketiga kolom, kedua trigger, dan fungsi belum ada meskipun pemeriksaan koneksi lulus. Server lokal lama dihentikan. Salinan data lima tabel aplikasi disimpan di `data/pre-mascot-1797696385341.json` dengan izin 0600 dan dibaca ulang untuk memeriksa isinya.
- **Migrasi** — Seluruh [supabase.sql](supabase.sql) berhasil dalam satu transaksi tanpa galat PostgreSQL atau percobaan ulang. SQL Editor mengonfirmasi tipe dan nilai awal ketiga kolom, kedua trigger aktif (`O`), serta fungsi `credit_mascot_stars(text,text)`. Bintang siswa lama cocok dengan perhitungan dari cadangan. Seluruh soal, progres, dan nilai kolom akun lama tetap sama.
- **Server** — `npm run check:supabase`, build, dan `npm test` lulus (50 soal dan kontrak REST dengan server tiruan). Log startup menunjukkan `cloud (Supabase)`. `GET /readyz` mengembalikan HTTP 200 dan `{"ok":true}`.
- **Uji peramban** — Siswa baru membuka latihan tanpa maskot. Kucing gratis tetap dipilih setelah muat ulang pada saldo nol. Pada akun uji dengan lima bintang dari dua level dan tanpa riwayat pilihan, Kucing mempertahankan saldo lima. Klik ganda pada konfirmasi Hamster mengurangi saldo sekali. Setelah keluar dan masuk kembali, Hamster, empat kesempatan, dan lima bintang tampil. API login mengonfirmasi avatar tetap sama.
- **Uji API aplikasi dan muat ulang** — Menyelesaikan level ketiga menambah tiga bintang dan tiga kesempatan. Mengulang soal menghasilkan nol poin tambahan. Setelah dua kali muat ulang, saldo tetap tujuh dengan delapan bintang. Akun, sesi, soal, dan progres kelas uji telah dibersihkan dan diperiksa ulang.
