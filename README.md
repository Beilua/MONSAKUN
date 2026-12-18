# Perpustakaan Monsakun (Pecahan kelas 4 SD)

React (frontend) + API Node.js + Supabase/PostgreSQL (cloud).

## 1. Coba di komputer sendiri (Node.js 22 atau lebih baru)
Salin `.env.example` menjadi `.env`. Isi `ADMIN_PASSWORD` (12–256 karakter) untuk membuat akun guru pada instalasi baru. Nama pengguna guru mengikuti `ADMIN_USER`.

    npm install
    npm start

    npm.cmd install
    npm.cmd start
Buka http://127.0.0.1:3000. Mode lokal mengikat server ke alamat loopback dan menyimpan data di `data/db-v3.json`.

Untuk mencoba dengan akun contoh, atur `LOCAL_DEMO=1` dan gunakan file data baru (misalnya `DATA_FILE=data/demo.json`). Jika `ADMIN_PASSWORD` kosong, demo memakai sandi guru di bawah ini.
- Siswa: NIS 000123, sandi siswa123
- Guru: guru, sandi guru123

Jika data lama masih memakai sandi guru demo, atur `ADMIN_USER` sesuai akun lama dan isi `ADMIN_PASSWORD` baru. Startup akan mengganti sandi lama dan pengguna harus masuk kembali.

Satu proses dapat membuka setiap file data lokal. Jika proses berhenti paksa dan meninggalkan file `.lock`, periksa PID di dalamnya. Hapus file kunci hanya setelah memastikan proses pemilik sudah berhenti.

`npm start` membangun ulang aset frontend di `dist/` sebelum server menyala. Saat server sudah berjalan, jalankan `npm run build` setelah mengubah frontend, lalu muat ulang halaman. Folder `dist/` adalah hasil build lokal dan diabaikan Git.

## 2. Simpan data di cloud (Supabase)
1. Buat proyek di supabase.com.
2. Buka SQL Editor, jalankan isi `supabase.sql` sebelum menjalankan server versi ini. Skrip bisa dijalankan ulang dan mempertahankan data yang ada. Jika indeks unik gagal dibuat, periksa nomor soal ganda pada level yang sama atau baris progres ganda untuk pasangan siswa dan soal. Selesaikan duplikatnya sebelum menjalankan ulang; transaksi gagal tidak mengubah tabel.
3. Salin `.env.example` menjadi `.env`, isi:
   - SUPABASE_URL: Project URL (HTTPS di production)
   - SUPABASE_SERVICE_KEY: secret key / service_role (RAHASIA, jangan taruh di client atau GitHub)
   - SESSION_SECRET: rahasia acak minimal 32 byte untuk production. Gunakan nilai yang sama setiap restart agar sesi yang masih berlaku tetap bisa dipakai.
   - ADMIN_USER dan ADMIN_PASSWORD: nama pengguna guru dan sandi 12–256 karakter untuk pembuatan akun cloud pertama.
4. `npm start`. Pada log harus tertulis "cloud (Supabase)". Basis data baru mendapatkan 50 soal dan akun guru secara otomatis.
   Siswa bisa registrasi sendiri bila KODE_KELAS diisi, atau akunnya dibuat guru lewat menu Data Siswa.
   Di komputer lokal registrasi terbuka tanpa kode.

Saat memperbarui server cloud, hentikan instance versi lama, jalankan ulang `supabase.sql`, lalu jalankan versi baru. Migrasi mengisi versi soal pada progres lama dari konten yang tersedia saat migrasi. Jika ada data lama yang tidak valid, transaksi dibatalkan. Perbaiki baris yang disebut dalam pesan PostgreSQL lalu jalankan ulang skrip. Pada mode lokal, startup melaporkan ID data yang tidak valid dan tidak menimpa file.

### Kelas dan riwayat penilaian

- Guru hanya melihat dan mengelola siswa serta soal di kelasnya. `ADMIN_CLASS` menentukan kelas akun guru dan bank soal pada instalasi baru. `REGISTRATION_CLASS` menentukan kelas pendaftaran mandiri dan mengikuti `ADMIN_CLASS` jika kosong. Formulir siswa tidak dapat memilih kelasnya.
- Migrasi mempertahankan label kelas yang sudah terisi dan memasukkan akun tanpa kelas ke `4A`. Setiap kelas lama mendapat salinan bank soal bersama, dengan progres siswa ditautkan ke salinan kelasnya. Periksa penugasan guru sebelum membuka akses. Untuk kelas baru setelah migrasi, operator menetapkan `users.kelas` akun guru dan menyediakan bank soal dengan `questions.kelas` yang sama.
- Siswa yang sudah memulai soal tetap melihat dan dinilai dengan versi saat memulai. Mengarsipkan soal menghapusnya dari daftar aktif dan syarat membuka level. Nilai yang sudah diperoleh tetap dihitung di peringkat. Versi soal sebelum migrasi hanya tersedia sejauh kontennya masih tersimpan.

## 3. Online-kan (contoh: Render, Web Service)
- Unggah sumber ke GitHub (`.env`, varian `.env.*` selain `.env.example`, `data/`, dan `dist/` diabaikan Git).
- Build command: `npm install && npm run build`
- Start command: `node server/index.js`
- Environment: semua isi .env ditambah NODE_ENV=production
- Gunakan `GET /readyz` untuk probe readiness. `GET /healthz` menandakan proses HTTP hidup. Saat penyimpanan cloud belum siap, API merespons `503` dan server mencoba lagi dengan jeda bertahap hingga 15 detik. Pembersihan sesi berjalan di latar belakang.

## Aturan permainan
- 5 level x 10 soal (dari spreadsheet bank soal pecahan). Level terbuka setelah level sebelumnya tuntas.
- Tiap soal: susun kartu (3 atau 4 slot), lalu isi bagian __.
- Poin dasar 100 / 80 / 60 / 40 sesuai percobaan. Salah susunan maupun salah isian dihitung.
- +10 bila benar pada percobaan pertama dalam waktu kurang dari 50 detik (dicatat server sejak bertemu goblin). Tepat 50 detik tidak mendapat bonus.
- x1,2 bila 3 soal sebelumnya beruntun benar pada percobaan pertama.
- Bobot level: 1-2 x1, 3-4 x1,5, 5 x2.
- Ranking: rata-rata poin per soal, minimal 20 soal. Seri: soal selesai terbanyak, lalu salah tersedikit.
- Batas dan bonus waktu dipakai bersama oleh server dan antarmuka dari `shared/scoring.js`. Aturan penilaian lain ada di `server/nilai.js`.

## Daftar API
| Method | Alamat | Akses |
|---|---|---|
| POST | /api/auth/login, /api/auth/register, /api/auth/logout | publik |
| GET | /api/auth/config | publik |
| GET | /api/me, /api/leaderboard | masuk |
| PUT | /api/me | siswa |
| GET | /api/levels, /api/levels/:id/questions | siswa |
| POST | /api/questions/:id/start, /api/questions/:id/answer | siswa |
| GET, POST | /api/admin/students (?search=) | guru |
| PUT, DELETE | /api/admin/students/:id | guru |
| GET, POST | /api/admin/questions | guru |
| PUT, DELETE | /api/admin/questions/:id | guru |

`GET /api/leaderboard` menampilkan peserta yang memenuhi syarat dari kelas pemanggil. Statistik pribadi ada di `me`. Papan skor dan daftar admin menerima `?page=1` dengan 50 baris per halaman dan penanda `more`. Daftar soal guru juga menerima `?level=`.

## Struktur
- client/ : React (Login, Siswa, Game, Guru)
- server/ : `index.js` (entry point), `startup.js` (inisialisasi), `app.js` (HTTP), `auth.js`, `accounts.js`, `game.js`, `admin.js`, `store.js` (penyimpanan), dan `soal.js` (bank soal awal)
- test/ : `npm test` menguji API dengan file lokal sementara dan kontrak penyimpanan dengan server REST tiruan

## Batasan
- Mode lokal memakai satu proses per file data. Instance cloud berbagi pembatas percobaan di PostgreSQL jika memakai `SESSION_SECRET` yang sama. Jika memakai reverse proxy, isi `TRUST_PROXY_IPS` dengan alamat proxy tepercaya yang menambahkan alamat koneksi langsung ke `X-Forwarded-For`. Tanpa pengaturan ini, pembatas memakai alamat koneksi langsung ke server. Pengguna yang berbagi satu alamat publik juga berbagi kuota per IP.
- Mode cloud belum diuji terhadap Supabase sungguhan; uji dulu sebelum dipakai siswa.
- Minta guru memeriksa bank soal sebelum uji coba.
- Pastikan gambar latar dan karakter boleh dipakai sebelum dipublikasikan.
