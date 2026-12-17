# Perpustakaan Monsakun (Pecahan kelas 4 SD)

React (frontend) + API Node.js + Supabase/PostgreSQL (cloud).

## 1. Coba di komputer sendiri (Node.js 22 atau lebih baru)
    npm.cmd install
    npm.cmd run build
    npm.cmd start
Buka http://localhost:3000. Tanpa pengaturan cloud, data tersimpan di data/db-v3.json.

Akun uji coba (hanya mode lokal):
- Siswa: NIS 000123, sandi siswa123
- Guru: guru, sandi guru123

Setelah mengubah file di folder client/, jalankan lagi `npm run build`.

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

Akun guru cloud lama yang masih memakai sandi demo akan diperbarui saat startup jika `ADMIN_USER` cocok dan `ADMIN_PASSWORD` baru sudah diisi. Sandi akun guru lain tetap berlaku. Sesi versi sebelumnya berakhir saat pembaruan dan pengguna masuk kembali satu kali.

## 3. Online-kan (contoh: Render, Web Service)
- Unggah folder ke GitHub (.env dan data/ sudah diabaikan .gitignore)
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment: semua isi .env ditambah NODE_ENV=production

## Aturan permainan
- 5 level x 10 soal (dari spreadsheet bank soal pecahan). Level terbuka setelah level sebelumnya tuntas.
- Tiap soal: susun kartu (3 atau 4 slot), lalu isi bagian __.
- Poin dasar 100 / 80 / 60 / 40 sesuai percobaan. Salah susunan maupun salah isian dihitung.
- +10 bila benar pada percobaan pertama di bawah 45 detik (waktu dicatat server sejak bertemu goblin).
- x1,2 bila 3 soal sebelumnya beruntun benar pada percobaan pertama.
- Bobot level: 1-2 x1, 3-4 x1,5, 5 x2.
- Ranking: rata-rata poin per soal, minimal 20 soal. Seri: soal selesai terbanyak, lalu salah tersedikit.
- Angka aturan ada di `server/nilai.js`.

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

## Struktur
- client/ : React (Login, Siswa, Game, Guru)
- server/ : index.js (API), store.js (penyimpanan), soal.js (bank soal awal)
- test/ : `npm test` menguji API dengan file lokal sementara dan kontrak penyimpanan dengan server REST tiruan

## Batasan
- Jalankan satu instance server. Antrean perubahan dan pembatas percobaan masih berlaku per proses. Pembatas per alamat memakai alamat koneksi langsung, sehingga pengguna di belakang proksi yang sama dapat berbagi kuota.
- Mode cloud belum diuji terhadap Supabase sungguhan; uji dulu sebelum dipakai siswa.
- Minta guru memeriksa bank soal sebelum uji coba.
- Pastikan gambar latar dan karakter boleh dipakai sebelum dipublikasikan.
