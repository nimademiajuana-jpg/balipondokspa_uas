# Bali Pondok Spa — Sistem Reservasi Online

Sistem reservasi dan manajemen operasional untuk **Bali Pondok Spa Ubud**. Dibangun dari PRD `BaliPondokSpaUbud-PRD-DESIGN-Mockup.docx` dan mockup admin v1.1, dengan penyesuaian pada keputusan terbaru: hanya dua peran pengguna (Admin/Pemilik dan Pelanggan), tanpa akun terapis, dan pelanggan tidak memilih terapis.

## Ringkasan fitur

**Sisi pelanggan**

- **Halaman masuk sebagai tampilan awal** (`/` → `/masuk`); tamu dapat melanjutkan ke situs publik tanpa akun.
- Homepage publik di `/beranda`, daftar layanan berbentuk **accordion** per kategori dengan animasi buka/tutup, harga, durasi, dan jumlah terapis.
- Form reservasi 2 langkah (**1. Treatment & Jadwal** → **2. Ringkasan & Konfirmasi**): treatment, tanggal, jam, jumlah tamu, ketersediaan bed, dan catatan digabung di tahap pertama; tahap kedua menampilkan detail pesanan, data pelanggan, durasi, dan estimasi total.
- **Tanggal & jam berupa dropdown**: tanggal menampilkan format “Senin, 7 Desember 2026”; dropdown jam hanya berisi slot yang tersedia dan otomatis menyesuaikan tanggal, durasi treatment, serta ketersediaan bed (termasuk jeda 30 menit). Panel ketersediaan bed tetap tampil.
- Reservasi masuk sebagai **Menunggu Konfirmasi** (tidak otomatis dikonfirmasi).
- Lacak reservasi dengan kode + nomor telepon.
- Registrasi/login, riwayat reservasi, status pembayaran, pembatalan mandiri (kebijakan TBD), dan edit profil.
- Notifikasi in-app untuk perubahan status dan pengingat jadwal (member).
- **Pilihan bahasa Indonesia / English** di seluruh antarmuka, dari halaman masuk sampai dashboard.

**Sisi admin**

- Dashboard operasional dari data aktual: reservasi hari ini, menunggu konfirmasi, bed terpakai, layanan selesai, pembayaran diterima, jadwal terapis, dan strip kalender tujuh hari.
- **Kalender operasional**: tampilan harian, mingguan, dan daftar; kolom per terapis atau per bed; warna status; klik blok untuk detail; klik slot kosong untuk reservasi baru.
- Manajemen reservasi: cari, filter tanggal/status, detail, konfirmasi via email, tolak, jadwal ulang, **edit paket/treatment** (harga & total tagihan dihitung ulang otomatis), **atur/ganti terapis**, penentuan bed, penyelesaian layanan, dan checkout/pembayaran.
- **Satu kolom Status** pada daftar reservasi yang menggabungkan status reservasi dan status pembayaran (tetap tersimpan terpisah di database); nominal pada tabel admin tampil tanpa awalan “Rp”.
- **CRM pelanggan terpusat**: member dan tamu digabung per nomor telepon; riwayat reservasi, treatment, pembayaran, serta catatan internal admin.
- **Notifikasi in-app**: reservasi baru, konfirmasi, jadwal ulang, pembatalan, pembayaran, dan pengingat H-1/hari ini.
- Master data terapis + jam kerja mingguan + cuti, layanan/paket, bed, pelanggan.
- Pencatatan pembayaran di lokasi (cash/debit/kredit), tanpa payment gateway.
- Laporan: **filter kombinasi** harian, bulanan, rentang tanggal, status pembayaran, dan status reservasi (auto-refresh + reset), ringkasan, layanan terpopuler, **pembayaran diterima** vs **estimasi nilai reservasi**, piutang, serta **export PDF profesional** (“LAPORAN PEMBAYARAN & PESANAN - BALI PONDOK SPA”) dengan 12 kolom, ringkasan jumlah pesanan/total tagihan/total uang masuk, dan pergantian halaman otomatis. PDF dapat diekspor sesuai filter aktif atau seluruh data.
- **Laporan booking bulanan**: pilih bulan & tahun → seluruh record reservasi periode tersebut (nama tamu, nationality, layanan, tanggal, jam, bed, status, pembayaran) beserta ringkasan Total booking / Paid / Unpaid, dihitung langsung dari database dan disegarkan otomatis.
- Pengaturan jam operasional, jeda perawatan, identitas spa, dan kebijakan pembatalan (TBD).

## Status deployment (produksi)

- **Live:** https://balipondokspaubud.vercel.app
- **Hosting:** Vercel (Root Directory `apps/web`) + PostgreSQL terkelola **Neon**.
- **API:** route handler same-origin `apps/web/src/app/api/[...path]/route.ts` menjalankan Express API tanpa service terpisah (`API_URL` tidak diatur di Vercel).
- **Mode data:** database asli; mode demo nonaktif di build produksi.
- **Health check:** https://balipondokspaubud.vercel.app/api/health → `{"ok":true,"service":"bali-pondok-spa-api","database":"up"}`.
- **Bootstrap data:** admin produksi, 13 layanan/paket, 3 terapis + jadwal, dan 3 bed dibuat lewat `npm run db:seed:production` (tanpa data demo).
- **Secret dan kredensial tidak disimpan di repo.**

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | Next.js 15.5 (App Router), React 19, Tailwind CSS v4, komponen bergaya shadcn/ui |
| Backend | Node.js + Express 5 (REST API), Zod |
| Database | PostgreSQL (Neon terkelola di produksi; PostgreSQL 17 portable untuk lokal), Prisma 6.19 |
| Auth | Sesi lokal: bcrypt + JWT HttpOnly cookie (**fallback Clerk**, lihat bagian batasan) |
| Bahasa/UI | TypeScript, Playfair Display + Plus Jakarta Sans |

Struktur:

```
apps/
  api/        Express API + Prisma schema + seed
  web/        Next.js App Router (publik + /admin)
scripts/      Start/stop/status PostgreSQL portable
docs/         Analisis, laporan pengujian, screenshot
.runtime/     PostgreSQL portable + data lokal (tidak untuk git)
```

Next.js memanggil `/api/*` lewat route handler bawaan
(`apps/web/src/app/api/[...path]/route.ts`), yang meneruskan request ke Express
lokal/external (sesuai `API_URL`) atau menjalankan Express langsung di dalam
fungsi serverless Vercel saat `API_URL` kosong. Dengan begitu cookie sesi tetap
same-origin di browser.

## Menjalankan secara lokal (Windows)

Prasyarat: **Node.js 22+** dan PowerShell.

```powershell
# 1. Install dependency
npm install

# 2. Jalankan PostgreSQL portable (port 55432)
npm run db:start

# 3. Buat skema database
npm run db:push

# 4. Isi data demo
npm run db:seed

# 5. Jalankan API + web
npm run dev
```

Buka:

- Web: http://localhost:3000 (langsung ke halaman masuk)
- Situs pelanggan: http://localhost:3000/beranda
- API health: http://localhost:4000/api/health
- Prisma Studio: `npm run db:studio`

Jika folder `.runtime/pgsql` belum ada, unduh PostgreSQL 17 binaries:

```
https://get.enterprisedb.com/postgresql/postgresql-17.6-1-windows-x64-binaries.zip
```

Ekstrak isinya ke `.runtime/pgsql` (sehingga ada `.runtime/pgsql/bin/pg_ctl.exe`), lalu jalankan `npm run db:start`. Inisialisasi pertama bisa memakan waktu 1–2 menit.

Hentikan database: `npm run db:stop`. Cek status: `npm run db:status`.

## Deploy

### Produksi saat ini: Vercel + Neon (gratis tanpa kartu)

Panduan lengkap: **[`docs/DEPLOY-VERCEL-NEON.md`](docs/DEPLOY-VERCEL-NEON.md)**.

Ringkasan langkah:

1. Buat database PostgreSQL di Neon/Supabase, ambil **direct connection string**
   (host tanpa `-pooler`, tambahkan `?sslmode=require`), lalu sinkronkan skema:
   ```powershell
   $env:DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   npm.cmd --prefix apps\api run db:push
   ```
2. Di Vercel, set **Root Directory** ke `apps/web` dan isi Environment Variables
   untuk **Production**:
   ```text
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   SESSION_SECRET="string-acak-minimal-32-karakter"
   WEB_ORIGIN="https://balipondokspaubud.vercel.app"
   APP_URL="https://balipondokspaubud.vercel.app"
   ```
   Jangan set `API_URL` bila memakai API bawaan same-origin; jangan gunakan
   host `-pooler` atau parameter `channel_binding` untuk `db:push`/Vercel.
3. Bootstrap produksi **tanpa data demo** (jalankan sekali dari komputer lokal):
   ```powershell
   $env:DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   $env:ADMIN_EMAIL="email-admin-anda"
   $env:ADMIN_PASSWORD="password-kuat-minimal-10-karakter"
   npm run db:seed:production
   ```
   Perintah ini membuat admin, 13 layanan/paket, 3 terapis + jadwal, 3 bed, dan
   menonaktifkan mode demo. Aman dijalankan berulang; password admin hanya
   di-reset bila `RESET_ADMIN_PASSWORD=true`.
4. **Redeploy** dari dashboard Vercel setelah membuat/mengubah Environment
   Variables. `NEXT_PUBLIC_DEMO_MODE` ditentukan saat build: aktif hanya jika
   tidak ada `API_URL` dan `DATABASE_URL`.
5. Verifikasi:
   ```powershell
   .\scripts\check-deploy.ps1 -WebUrl "https://balipondokspaubud.vercel.app"
   # atau buka /api/health -> {"ok":true,"service":"bali-pondok-spa-api","database":"up"}
   ```

Troubleshooting singkat:

- `/api/health` 503 `{"ok":false,"database":"down"}` → cek nilai `DATABASE_URL`
  (password asli, bukan placeholder), pastikan tersimpan di Production, lalu
  **Redeploy**.
- Halaman masih menampilkan “Mode demo” → `DATABASE_URL` tidak ada saat build;
  simpan di Production lalu **Redeploy**.
- Token `/api/*` dilayani route handler `apps/web/src/app/api/[...path]/route.ts`
  (same-origin), sehingga cookie sesi tetap aman.

### Alternatif lama: API terpisah di Railway/Render

Panduan: **[`docs/DEPLOY-VERCEL-RAILWAY.md`](docs/DEPLOY-VERCEL-RAILWAY.md)** dan
**[`docs/DEPLOY-RENDER.md`](docs/DEPLOY-RENDER.md)**.

- `Dockerfile.api` (Express, privat) dan `Dockerfile.web` (Next.js, publik).
- Database PostgreSQL terkelola; web memanggil API lewat `API_URL`.

Checklist keamanan minimum: gunakan `SESSION_SECRET` acak, jangan commit
kredensial/secret, ganti akun demo, batasi akses ke dashboard admin, dan
gunakan `DATABASE_URL` dari database terkelola.

## Akun demo

| Peran | Email | Password |
|---|---|---|
| Admin / Pemilik | `admin@balipondokspa.demo` | `Admin123!` |
| Pelanggan | `sarah@demo.id` | `Customer123!` |

Data demo hanya dibuat oleh `npm run db:seed` untuk lingkungan lokal. Jangan
gunakan kredensial ini di produksi; deployment memakai admin dan data master
dari `npm run db:seed:production` (tanpa data demo, lihat panduan deploy).

## Aturan bisnis yang diterapkan

1. Reservasi baru selalu `PENDING` (Menunggu Konfirmasi).
2. Konfirmasi hanya oleh admin; sistem menetapkan terapis otomatis, admin memilih bed.
3. Durasi treatment menentukan interval jadwal; jeda perawatan (default 15 menit) ikut diperhitungkan saat cek benturan.
4. Satu terapis tidak boleh punya dua reservasi yang bertabrakan; satu bed juga tidak — termasuk **jeda 30 menit (spare time) setelah layanan selesai**. Bed yang sedang dipakai atau masih dalam jeda berstatus `Unavailable`.
5. Treatment seperti Four Hands mewajibkan **tepat 2 terapis** (`requiredTherapists`). Relasi `ReservationTherapist` mendukung banyak terapis per reservasi.
6. Jadwal harus berada di dalam jam operasional (06.00–23.00 WITA) dan selesai sebelum jam tutup.
7. Reservasi `REJECTED`/`CANCELLED` tidak memblokir jadwal.
8. Pembayaran hanya dicatat admin; status `UNPAID`/`PAID`; nominal harus sama dengan total reservasi. Pembayaran tidak bergantung pada status layanan.
9. Admin menandai layanan **Selesai** setelah treatment; tidak ada status “Menunggu” atau “Mulai Layanan”.
10. Laporan memisahkan **uang diterima** (tabel `Payment`) dari **estimasi nilai reservasi** (total reservasi aktif).
11. Batas pembatalan X jam **TBD**: tidak ada angka yang dikarang. Saat `cancellationCutoffHours = null`, pelanggan boleh membatalkan sebelum jadwal dimulai dan selama belum lunas; UI menampilkan status TBD.

## Workflow booking (4 tahap)

1. **Request Received** — customer mengirim booking (`PENDING`).
2. **Admin Confirmed** - admin mengirim email konfirmasi; sistem menetapkan terapis otomatis dan admin memilih bed (`CONFIRMED`/`RESCHEDULED`). Status pelanggan menjadi **Confirm** hanya setelah email berhasil dikirim.
3. **Payment Pending** — setelah admin confirmed, booking menunggu pembayaran di lokasi (`paymentStatus = UNPAID`).
4. **Paid** — admin mencatat pembayaran (`paymentStatus = PAID`).
5. **Service Complete** — admin menandai layanan selesai; hanya dapat dilakukan setelah pembayaran dicatat (`COMPLETED`).

Status `Rejected`/`Cancelled` tetap tersedia. Pembayaran tidak dapat dicatat sebelum admin mengonfirmasi booking.

## Email konfirmasi

Email dikirim saat admin menekan **Kirim email konfirmasi** pada reservasi Pending. Isi: nama, Booking ID, layanan, terapis otomatis, tanggal/jam, lokasi, status Confirmed, total, dan instruksi pembayaran di lokasi. Status reservasi berubah menjadi **Confirm** hanya jika email berstatus `SENT` (dedupe `EmailLog`).

Konfigurasi SMTP di `apps/api/.env`:

```
APP_URL="https://domain-anda.com"
SMTP_HOST="smtp.provider.com"
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="..."
SMTP_PASS="..."
SMTP_FROM="Bali Pondok Spa <no-reply@domain.com>"
SMTP_REPLY_TO="pondokspaubud@gmail.com"
```

Jika SMTP belum diisi atau pengiriman gagal, konfirmasi **tidak** diterapkan: status tetap `PENDING` (Unconfirm), penugasan terapis/bed otomatis dibatalkan, dan `EmailLog` mencatat `NOT_CONFIGURED`/`FAILED`. Tidak ada simulasi pengiriman.

## Nationality

- Profil pelanggan memakai **Nationality** (dropdown 250+ negara), bukan alamat.
- Kolom `address` lama tetap disimpan di database untuk preservasi data, tetapi tidak ditampilkan/dipakai lagi.
- Nationality tampil di daftar pelanggan, detail pelanggan, dan form profil; admin dapat mengubah nationality member dari detail pelanggan.

## Ketersediaan terapis

- Halaman **Terapis** menampilkan jam kerja, penugasan, dan **slot tersedia** per tanggal.
- Ketersediaan bed dan slot ditampilkan pada form booking pelanggan sebelum reservasi dikirim.
- Slot yang sudah dipesan otomatis dikeluarkan dari daftar tersedia; validasi benturan tetap dilakukan backend.

## Ketersediaan bed & jeda 30 menit (spare time)

- Status bed hanya dua: **Available** dan **Unavailable**. Tidak ada status Cleaning/Maintenance/Spare Time — jeda hanya perhitungan waktu internal.
- Bed dianggap `Unavailable` selama layanan berlangsung **dan** selama **30 menit** setelah layanan selesai (`BED_SPARE_MINUTES` di `apps/api/src/lib/reservation.ts`). Contoh: layanan 10.00–11.00 → bed `Unavailable` 10.00–11.30, kembali `Available` pukul 11.30.
- Status **dihitung dari data reservasi di database setiap kali diminta** (tidak disimpan), sehingga otomatis berubah saat reservasi dibuat, dibatalkan, atau jadwalnya diubah. Waktu mengikuti WITA.
- **Sisi pelanggan**: panel “Ketersediaan bed” pada langkah tanggal menampilkan nama bed, area, dan status Available/Unavailable untuk jam yang dipilih, plus ringkasan “X dari Y bed tersedia”.
- **Sisi admin**: halaman **Bed** menampilkan status Available/Unavailable semua bed (termasuk masa jeda) beserta pemakaian saat ini; dashboard dan laporan memakai aturan yang sama.
- **Anti double booking**: backend memeriksa bentrok `layanan + jeda 30 menit` per bed sebelum reservasi disimpan (`checkSlot`, pemilihan bed saat pembuatan publik/walk-in, dan `autoAssignSlot` saat konfirmasi). Jika semua bed terpakai, request ditolak `409 NO_BED`.
- Pembatalan (`REJECTED`/`CANCELLED`) tidak lagi memblokir bed; perubahan jadwal memindahkan blokir ke jam baru secara otomatis.

## Highest Value di laporan

- Grafik reservasi dan pembayaran menandai batang dengan nilai tertinggi secara otomatis (label “Highest”).
- Ringkasan “Highest Value” menampilkan tanggal dan nilai aktual.
- Layanan dengan jumlah booking tertinggi juga diberi label Highest.

## Keamanan & kualitas

- Password di-hash bcrypt (cost 12), sesi JWT HS256 di cookie `HttpOnly`, `SameSite=Lax`.
- RBAC: `/api/admin/*` hanya `ADMIN`; `/api/my/*` hanya pemilik data (berdasarkan `customerId` atau nomor telepon terverifikasi).
- Validasi Zod di backend; validasi form di frontend.
- Rate limit hanya untuk login/registrasi dan pembuatan reservasi — bukan untuk endpoint baca.
- Helmet, CORS terbatas, body limit 200 KB.
- Kondisi loading, empty, error, dan konfirmasi hapus tersedia.
- Aksesibilitas: label form, focus ring, status memakai teks + ikon (bukan warna saja), target sentuh ≥44px di mobile.

## Batasan lingkungan saat ini (penting)

1. **Clerk v6 belum aktif.** Produksi saat ini memakai auth lokal di `apps/api/src/lib/auth.ts` (bcrypt + JWT HS256 di cookie `HttpOnly`), bukan Clerk. Migrasi ke Clerk dapat dilakukan tanpa mengubah aturan bisnis.
2. **PostgreSQL lokal berjalan portable** pada `127.0.0.1:55432` untuk pengembangan. Produksi memakai PostgreSQL terkelola **Neon** melalui `DATABASE_URL` di Vercel.
3. **Produksi sudah dideploy** di Vercel + Neon: https://balipondokspaubud.vercel.app. Pengujian lokal tetap dapat memakai PostgreSQL portable.
4. **Tidak ada payment gateway** sesuai PRD; pembayaran hanya dicatat admin.
5. **Notifikasi eksternal:** notifikasi in-app berjalan di dalam sistem (bell admin/member); email konfirmasi reservasi memakai SMTP bila dikonfigurasi. WhatsApp dan SMS belum diintegrasikan.
6. **Backup:** untuk lokal, `pg_dump` tersedia di `.runtime/pgsql/bin`. Contoh:
   ```powershell
   .\.runtime\pgsql\bin\pg_dump.exe -h 127.0.0.1 -p 55432 -U postgres -Fc bali_pondok_spa > backup.dump
   ```
   Restore: `pg_restore -h 127.0.0.1 -p 55432 -U postgres -d bali_pondok_spa backup.dump`.
   Untuk Neon, gunakan fitur backup/branch Neon atau `pg_dump` dengan `DATABASE_URL` produksi.

## Kontak operasional

- Telepon/WhatsApp pemilik: **+62 878-4836-2050**
- Email: **pondokspaubud@gmail.com**
- Lokasi: **https://maps.app.goo.gl/3J5A3t2VAdcQBvCf8**
- Nilai ini tersimpan di tabel `Setting` dan dapat diubah dari `/admin/pengaturan`.

## Bahasa (ID/EN)

- Tombol **ID / EN** tersedia di top bar situs, menu mobile, top bar admin, dan halaman masuk.
- Pilihan disimpan pada cookie `bps_lang` dan bertahan setelah reload.
- Seluruh label antarmuka, status, tombol, pesan validasi umum, tanggal, mata uang, dan deskripsi treatment dialihbahasakan.
- Data yang diisi pengguna (nama, catatan) tidak diterjemahkan.
- Jika Anda menambah teks baru di UI, tambahkan padanannya di `apps/web/src/lib/i18n.ts` (kunci = teks Indonesia).

## Alur masuk

1. Membuka `/` selalu diarahkan ke `/masuk`.
2. Setelah login: admin → `/admin`, pelanggan → `/akun`.
3. Tamu memilih **“Lihat situs & reservasi sebagai tamu”** untuk membuka `/beranda` dan tetap bisa reservasi tanpa akun.

## Aset brand

Logo resmi diambil dari website Bali Pondok Spa (`https://balipondokspa.com/`) dan disimpan lokal:

- `apps/web/public/brand/bali-pondok-spa.png` — wordmark transparan (header, footer, login).
- `apps/web/public/brand/bali-pondok-spa-light.png` — versi krem untuk sidebar admin.
- `apps/web/public/brand/bali-pondok-spa-mark.png` + `icon.png` — mark untuk favicon.

Hanya logo yang digunakan; tidak menyalin layout, konten, atau aset lain dari website tersebut.

## Variabel lingkungan

`apps/api/.env`

```
DATABASE_URL="postgresql://postgres@127.0.0.1:55432/bali_pondok_spa?schema=public"
PORT=4000
WEB_ORIGIN="http://localhost:3000"
SESSION_SECRET="ganti-dengan-string-acak-panjang"
NODE_ENV=development
```

`apps/web/.env.local`

```
API_URL="http://127.0.0.1:4000"
```

`NEXT_PUBLIC_DEMO_MODE` dihitung otomatis saat build: aktif hanya jika tidak ada
`API_URL` dan tidak ada `DATABASE_URL`.

Produksi (Vercel → Project Settings → Environments → Production):

```text
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
SESSION_SECRET="string-acak-minimal-32-karakter"
WEB_ORIGIN="https://balipondokspaubud.vercel.app"
APP_URL="https://balipondokspaubud.vercel.app"
```

- Jangan set `API_URL` di Vercel bila memakai API bawaan same-origin.
- `NEXT_PUBLIC_DEMO_MODE` tidak perlu diisi manual di Vercel; nilainya mengikuti
  ada/tidaknya `DATABASE_URL` saat build.
- `ADMIN_EMAIL` dan `ADMIN_PASSWORD` hanya dibutuhkan saat menjalankan
  `npm run db:seed:production` dari lokal, tidak perlu disimpan permanen di Vercel.
- Setelah mengubah Environment Variables, lakukan **Redeploy** agar perubahan
  terbaca oleh deployment baru.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | API (4000) + web (3000) |
| `npm run build` | Build produksi Next.js |
| `npm run db:start` / `db:stop` / `db:status` | Kelola PostgreSQL portable |
| `npm run db:push` | Sinkronkan skema Prisma |
| `npm run db:seed` | Reset & isi data demo (lokal) |
| `npm run db:seed:production` | Bootstrap produksi tanpa data demo (butuh `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) |
| `npm run db:studio` | Prisma Studio |
| `.\scripts\check-deploy.ps1 -WebUrl "https://balipondokspaubud.vercel.app"` | Cek health API dan tampilan live |

## Pengujian

Ringkasan pengujian manual dan otomatis ada di [`docs/TESTING.md`](docs/TESTING.md), analisis PRD dan keputusan implementasi di [`docs/PRD-ANALYSIS.md`](docs/PRD-ANALYSIS.md). Screenshot ada di `docs/*.png`.

Verifikasi deployment live dapat dijalankan dengan:

```powershell
.\scripts\check-deploy.ps1 -WebUrl "https://balipondokspaubud.vercel.app"
```

Script memeriksa `/api/health`, halaman `/masuk`, dan memberi peringatan bila mode demo masih aktif di build produksi.
