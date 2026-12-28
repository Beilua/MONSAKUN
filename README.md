# Perpustakaan Monsakun (Pecahan kelas 4 SD)

React (frontend) + API Node.js + Supabase/PostgreSQL (cloud).

## 1. Coba di komputer sendiri (Node.js 22 atau lebih baru)
Salin `.env.example` menjadi `.env`. Isi `ADMIN_PASSWORD` (12–256 karakter) untuk membuat akun guru pada instalasi baru. Nama pengguna guru mengikuti `ADMIN_USER`.

    npm install
    npm run build
    npm start

    npm.cmd install
    npm.cmd run build
    npm.cmd start
Buka http://127.0.0.1:3000. Mode lokal mengikat server ke alamat loopback dan menyimpan data di `data/db-v3.json`.

Untuk mencoba dengan akun contoh, atur `LOCAL_DEMO=1` dan gunakan file data baru (misalnya `DATA_FILE=data/demo.json`). Jika `ADMIN_PASSWORD` kosong, demo memakai sandi guru di bawah ini.
- Siswa: nama Siswa Contoh, sandi siswa123
- Guru: guru, sandi guru123

Jika data lama masih memakai sandi guru demo, atur `ADMIN_USER` sesuai akun lama dan isi `ADMIN_PASSWORD` baru. Startup akan mengganti sandi lama dan pengguna harus masuk kembali.

Untuk mengganti kata sandi akun guru yang sudah ada, jalankan `npm run reset:admin` langsung dari terminal. Pastikan username, kelas, dan penyimpanan yang ditampilkan sesuai. Masukkan kata sandi baru dua kali pada prompt tersembunyi. Untuk penyimpanan file lokal, hentikan server sebelum reset dan mulai ulang sesudahnya.


Satu proses dapat membuka setiap file data lokal. Jika proses berhenti paksa dan meninggalkan file `.lock`, periksa PID di dalamnya. Hapus file kunci hanya setelah memastikan proses pemilik sudah berhenti.

Setelah mengubah file di folder client/, jalankan lagi `npm run build`.

Siswa masuk menggunakan nama yang tercatat di akun. Nama siswa harus unik. Tambahkan nama belakang atau inisial jika ada nama yang sama. Jika nama siswa diubah, gunakan nama terbaru untuk masuk.

## 2. Simpan data di cloud (Supabase)
1. Buat proyek di supabase.com.
2. Buka SQL Editor, jalankan isi `supabase.sql` sebelum menjalankan server versi ini. Skrip bisa dijalankan ulang dan mempertahankan data yang ada. Jika indeks unik gagal dibuat, periksa nama siswa yang sama, nomor soal ganda pada level yang sama atau baris progres ganda untuk pasangan siswa dan soal. Selesaikan duplikatnya sebelum menjalankan ulang; transaksi gagal tidak mengubah tabel.
3. Salin `.env.example` menjadi `.env`, isi:
   - SUPABASE_URL: Project URL (HTTPS di production)
   - SUPABASE_SERVICE_KEY: secret key / service_role (RAHASIA, jangan taruh di client atau GitHub)
   - SESSION_SECRET: rahasia acak minimal 32 byte untuk production. Gunakan nilai yang sama setiap restart agar sesi yang masih berlaku tetap bisa dipakai.
   - ADMIN_USER dan ADMIN_PASSWORD: nama pengguna guru dan sandi 12–256 karakter untuk pembuatan akun cloud pertama.
4. Jalankan `npm run check:supabase` untuk memeriksa koneksi dan akses tabel tanpa mengubah data. Setelah berhasil, jalankan `npm start`. Pada log harus tertulis "cloud (Supabase)". Basis data baru mendapatkan 50 soal dan akun guru secara otomatis.
   Siswa bisa registrasi sendiri bila KODE_KELAS diisi, atau akunnya dibuat guru lewat menu Data Siswa.
   Dalam mode file lokal, registrasi terbuka tanpa kode. Mode Supabase di laptop tetap memerlukan kode kelas.

Untuk rekan satu tim, gunakan Node.js 22+, jalankan `npm ci`, lalu buat .env di komputer rekan. Git mengabaikan .env. Ambil Project URL dari proyek yang sama dan secret key melalui akses dashboard tim atau pengelola kata sandi. Samakan SESSION_SECRET dan pengaturan kelas pada server yang berbagi database. Jalankan pemeriksaan di atas, lalu buka http://127.0.0.1:3000 setelah server menyala. Akun dan progres tersimpan bersama. Data dari data/db-v3.json tidak otomatis disalin ke Supabase.

Saat memperbarui server cloud, hentikan instance versi lama, jalankan ulang `supabase.sql`, lalu jalankan versi baru. Migrasi juga mencatat bintang per level yang sudah ada sebagai kesempatan mengganti teman. Pilihan pertama gratis. Setiap bintang baru memberi satu kesempatan, dan mengganti teman tidak mengurangi bintang level. Pilihan dan sisa kesempatan tersimpan di akun siswa. Migrasi mengisi versi soal pada progres lama dari konten yang tersedia saat migrasi. Jika ada data lama yang tidak valid, transaksi dibatalkan. Perbaiki baris yang disebut dalam pesan PostgreSQL lalu jalankan ulang skrip. Pada mode lokal, startup melaporkan ID data yang tidak valid dan tidak menimpa file.

Saat hadiah Misi pertama kali ditambahkan, pilihan karakter siswa lama diatur ke Pembawa Obor. Progres soal tetap tersimpan dan misi yang sudah selesai dapat diklaim. Setelah itu siswa dapat membeli karakter di Biodata dengan berlian.

### Kelas dan riwayat penilaian

- Guru hanya melihat dan mengelola siswa serta soal di kelasnya. `ADMIN_CLASS` menentukan kelas akun guru dan bank soal pada instalasi baru. `REGISTRATION_CLASS` menentukan kelas pendaftaran mandiri dan mengikuti `ADMIN_CLASS` jika kosong. Formulir siswa tidak dapat memilih kelasnya.
- Migrasi mempertahankan label kelas yang sudah terisi. Akun tanpa kelas dan bank soal lama masuk `4A`. Jika database memuat beberapa kelas, periksa penugasan guru sebelum membuka akses. Untuk kelas tambahan, operator menetapkan `users.kelas` akun guru dan menyediakan bank soal dengan `questions.kelas` yang sama. Kelas tambahan tidak otomatis mendapat salinan bank soal lama.
- Siswa yang sudah memulai soal tetap melihat dan dinilai dengan versi saat memulai. Mengarsipkan soal menghapusnya dari daftar aktif dan syarat membuka level. Nilai yang sudah diperoleh tetap dihitung di peringkat. Versi soal sebelum migrasi hanya tersedia sejauh kontennya masih tersimpan.

## 3. Online-kan (contoh: Render, Web Service)
- Unggah folder ke GitHub (.env dan data/ sudah diabaikan .gitignore)
- Build command: `npm ci && npm run build`
- Start command: `node server/index.js`
- Environment: semua isi .env ditambah NODE_ENV=production
- Gunakan `GET /readyz` untuk probe readiness. `GET /healthz` menandakan proses HTTP hidup. Saat penyimpanan cloud belum siap, API merespons `503` dan server mencoba lagi dengan jeda bertahap hingga 15 detik. Pembersihan sesi berjalan di latar belakang.

## Aturan permainan
- 5 level × 10 soal dari Bank Soal Matematika Kelas 4, dengan dua level lembar kerja digabung ke setiap level permainan. Level terbuka setelah level sebelumnya tuntas.
- Soal bank: susun tiga kartu, pilih satu dari tiga jawaban untuk bagian __, lalu baca umpan balik setelah benar. Soal yang tidak punya pilihan tetap memakai isian teks.
- Poin dasar 100 / 80 / 60 / 40 sesuai percobaan. Salah susunan maupun salah isian dihitung.
- +10 bila benar pada percobaan pertama di bawah 45 detik (waktu dicatat server sejak bertemu goblin).
- x1,2 bila 3 soal sebelumnya beruntun benar pada percobaan pertama.
- Bobot level: 1-2 x1, 3-4 x1,5, 5 x2.
- Ranking: rata-rata poin per soal untuk semua siswa terdaftar (0 jika belum menyelesaikan soal). Seri: soal selesai terbanyak, lalu salah tersedikit.
- Siswa bisa menjawab semua pertanyaan **Suara Petualang** yang tersisa kapan saja di **Lainnya → Survei**. Setiap lima soal selesai, pertanyaan untuk pencapaian itu muncul sebelum lanjut jika belum dijawab. Survei akhir menggantikan survei kelipatan lima bila waktunya bertepatan. Siswa yang belum menyelesaikan lima soal bisa mengisi satu pertanyaan opsional di **Lainnya → Survei**. Guru melihat rekap tanpa nama per kelas di **Hasil Survei**.
- Siswa lama mulai menerima survei pada kelipatan lima berikutnya. Jalankan ulang `supabase.sql` sebelum memperbarui server cloud.
- Angka aturan ada di `server/nilai.js`.

## Daftar API
| Method | Alamat | Akses |
|---|---|---|
| POST | /api/auth/login, /api/auth/register, /api/auth/logout | publik |
| GET | /api/auth/config | publik |
| GET | /api/me, /api/leaderboard | masuk |
| PUT | /api/me | siswa |
| PUT | /api/companion | siswa |
| GET | /api/levels, /api/levels/:id/questions | siswa |
| POST | /api/questions/:id/start, /api/questions/:id/answer | siswa |
| GET, POST | /api/surveys (GET), /api/surveys/:id (POST) | siswa |
| GET | /api/admin/surveys | guru |
| GET, POST | /api/admin/students (?search=) | guru |
| PUT, DELETE | /api/admin/students/:id | guru |
| GET, POST | /api/admin/questions | guru |
| PUT, DELETE | /api/admin/questions/:id | guru |

`GET /api/leaderboard` menampilkan semua siswa terdaftar dari semua kelas. Statistik pribadi ada di `me`. Papan skor dan daftar admin menerima `?page=1` dengan 50 baris per halaman dan penanda `more`. Daftar soal guru juga menerima `?level=`.

## Struktur
- client/ : React (Login, Siswa, Game, Guru)
- server/ : index.js (API), store.js (penyimpanan), soal.js (bank soal awal)
- test/ : `npm test` menguji API dengan file lokal sementara dan kontrak penyimpanan dengan server REST tiruan

## Batasan
- Mode lokal memakai satu proses per file data. Instance cloud berbagi pembatas percobaan di PostgreSQL jika memakai `SESSION_SECRET` yang sama. Jika memakai reverse proxy, isi `TRUST_PROXY_IPS` dengan alamat proxy tepercaya yang menambahkan alamat koneksi langsung ke `X-Forwarded-For`. Tanpa pengaturan ini, pembatas memakai alamat koneksi langsung ke server. Pengguna yang berbagi satu alamat publik juga berbagi kuota per IP.
- Setelah deployment, buka URL HTTPS layanan, periksa /readyz, lalu coba daftar, keluar, dan masuk kembali dengan akun uji siswa. Bagikan URL layanan dan kode kelas kepada siswa.
- Minta guru memeriksa bank soal sebelum uji coba.
- Pastikan gambar latar dan karakter boleh dipakai sebelum dipublikasikan.

Efek suara piksel oleh JDSherbert dari [Pixel Game Essentials SFX Pack](https://jdsherbert.itch.io/pixel-game-essentials-sfx-pack).

Musik latar “Pineapple Under The Sea” oleh Pizza Doggy dari [Cozy Tunes](https://pizzadoggy.itch.io/cozy-tunes).


### Memperbarui bank soal kelas

Instalasi baru langsung memakai bank terbaru. Untuk kelas yang sudah ada, jalankan pratinjau dengan konfigurasi penyimpanan kelas tersebut.

```sh
npm run upgrade:questions -- 4A
```

Untuk Supabase, jalankan [supabase.sql](supabase.sql), lalu [supabase-upgrade-questions.sql](supabase-upgrade-questions.sql), sebelum melakukan pratinjau atau penerapan. Untuk penyimpanan file lokal, hentikan server sebentar sebelum menerapkan perubahan agar perintah dapat mengambil kunci file.

```sh
npm run upgrade:questions -- 4A --apply
```

Perintah memperbarui soal bawaan aktif yang masih sama persis dengan versi awal. Soal yang pernah diedit, diarsipkan, atau tidak bisa dikenali tetap tersedia sesuai statusnya. Siswa melanjutkan soal yang sudah mulai atau selesai menggunakan kartu asli dan mempertahankan nilai mereka.
