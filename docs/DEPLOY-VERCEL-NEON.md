# Deploy Vercel + Neon/Supabase (tanpa kartu, satu project)

Panduan ini menjalankan **web Next.js dan API Express dalam satu deployment
Vercel**, dengan database PostgreSQL gratis dari **Neon** atau **Supabase**.
Tidak perlu Render/Railway dan tidak perlu mengisi kartu kredit.

```
Browser -> https://balipondokspaubud.vercel.app
              |
              +-- halaman Next.js
              |
              +-- /api/* -> Route Handler Vercel (apps/web/src/app/api/[...path])
                                |
                                +-- Express (apps/api/src/app.ts)
                                       |
                                       +-- PostgreSQL (Neon/Supabase)
```

Route handler `/api/[...path]` membungkus Express yang sama dengan mode lokal,
jadi cookie sesi tetap same-origin dan semua fitur (PDF, email, reservasi)
berjalan seperti biasa.

---

## 1. Buat database gratis (pilih salah satu)

### A. Neon (disarankan)

1. Buka <https://neon.tech> -> login dengan GitHub -> **Create project**.
2. Isi nama project, pilih region terdekat (mis. **Singapore**).
3. Setelah project dibuat, copy **Connection string** (Direct connection),
   bentuknya kira-kira:

   ```text
   postgresql://neondb_owner:PASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

   Jika password mengandung karakter khusus (`@`, `#`, `%`, dll), URL-encode
   dulu atau reset password Neon.

### B. Supabase

1. Buka <https://supabase.com> -> login dengan GitHub -> **New project**.
2. Pilih region **Southeast Asia (Singapore)**, isi database password.
3. Buka **Connect** -> **Session pooler** (port `5432`).
4. Copy connection string, ganti `[YOUR-PASSWORD]`, tambahkan
   `?sslmode=require` bila belum ada:

   ```text
   postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```

Simpan connection string ini sebagai `DATABASE_URL`.

---

## 2. Buat tabel & akun admin (sekali saja)

Jalankan dari folder project di laptop (PowerShell), memakai `DATABASE_URL`
dari langkah 1:

```powershell
$env:DATABASE_URL="postgresql://..."

# 1) Buat semua tabel dari apps/api/prisma/schema.prisma
npm run db:push

# 2) Buat admin + 13 layanan + terapis + bed (tanpa data demo)
$env:ADMIN_EMAIL="admin@domainanda.com"
$env:ADMIN_PASSWORD="password-kuat-minimal-10-karakter"
$env:ADMIN_NAME="Admin Bali Pondok Spa"
npm run db:seed:production

# 3) Hapus password dari sesi terminal
Remove-Item Env:ADMIN_PASSWORD
```

`db:seed:production` aman dijalankan ulang. Jangan jalankan `npm run db:seed`
(itu mengisi data demo).

Checkpoint: di dashboard Neon/Supabase tabel `User`, `Reservation`, `Service`,
`Setting`, dll sudah ada.

---

## 3. Isi Environment Variables di Vercel

Buka Vercel -> project `bali_pondok_spa_ubud` -> **Settings** ->
**Environment Variables**. Tambahkan untuk **Production** (dan Preview bila
ingin):

| Key | Nilai |
|---|---|
| `DATABASE_URL` | connection string dari langkah 1 |
| `SESSION_SECRET` | string acak panjang (minimal 32 karakter) |
| `WEB_ORIGIN` | `https://balipondokspaubud.vercel.app` |
| `APP_URL` | `https://balipondokspaubud.vercel.app` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_REPLY_TO` | opsional, untuk email konfirmasi |

Generate `SESSION_SECRET` di PowerShell:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
```

**Penting:** hapus / kosongkan `API_URL` di Vercel. Jika `API_URL` masih diisi,
Vercel akan meneruskan `/api/*` ke alamat lama (Railway/Render) yang belum
tentu hidup.

Pastikan juga pengaturan project Vercel:

- **Root Directory**: `apps/web`
- **Framework Preset**: `Next.js`
- **Build Command**: default (`npm run build`) — script di `apps/web/package.json`
  sudah menjalankan `prisma generate` lalu `next build`.
- **Install Command**: default.
- Jika muncul opsi **Include source files outside of the Root Directory in the Build Step**,
  pastikan aktif (dibutuhkan karena API diimpor dari `apps/api`).

---

## 4. Redeploy

Vercel -> **Deployments** -> deployment terakhir -> **Redeploy**.

Redeploy wajib setelah mengubah Environment Variables karena status mode demo
(`NEXT_PUBLIC_DEMO_MODE`) ditentukan saat build.

Buka:

```text
https://balipondokspaubud.vercel.app/api/health
```

Hasil yang benar:

```json
{"ok":true,"service":"bali-pondok-spa-api","database":"up"}
```

Jika muncul `{"ok":false,"database":"down"}` (HTTP 503), cek `DATABASE_URL`.

---

## 5. Verifikasi

```powershell
.\scripts\check-deploy.ps1 -WebUrl "https://balipondokspaubud.vercel.app"
```

Lalu cek manual:

- [ ] Banner “Mode demo” sudah hilang di `/masuk` dan `/beranda`.
- [ ] Login admin (`ADMIN_EMAIL` + `ADMIN_PASSWORD`) -> dashboard terbuka.
- [ ] Reservasi dari HP muncul di dashboard admin di laptop.
- [ ] Export PDF laporan dari `/admin/laporan` berhasil.
- [ ] Ganti data terapis/bed/layanan di admin tersimpan setelah reload.

---

## 6. Troubleshooting

| Gejala | Penyebab & solusi |
|---|---|
| Masih ada banner “Mode demo” | `DATABASE_URL` belum diisi saat build, atau deployment belum di-redeploy. Isi lalu redeploy. |
| `/api/health` 503 | `DATABASE_URL` salah, password belum di-URL-encode, atau project Supabase/Neon sedang pause. |
| `/api/health` 404 | Pastikan Root Directory Vercel `apps/web` dan kode terbaru sudah ter-push ke branch yang di-deploy. |
| Login gagal / error 500 | `SESSION_SECRET` belum diisi; set lalu redeploy. |
| `P1001` / `P1017` | Database tidak bisa diakses dari Vercel; pakai connection string **pooler/session** Supabase atau direct Neon dengan `?sslmode=require`. |
| Email konfirmasi gagal | Variabel `SMTP_*` belum lengkap; status reservasi tetap PENDING dan tercatat di `EmailLog`. |
| API terasa lambat setelah lama tidak dibuka | Neon free men-suspend compute dan bangun beberapa detik saat request pertama; Supabase free mem-pause project setelah tidak aktif. Buka `/api/health` dulu sebelum presentasi. |

---

## 7. Mode lama tetap didukung

- **Lokal**: tetap jalankan `npm run dev` dengan `apps/web/.env.local`
  berisi `API_URL=http://127.0.0.1:4000`; route handler akan mem-proxy ke API
  lokal tersebut.
- **API terpisah (Railway/Render/VPS)**: isi `API_URL` di Vercel dan route
  handler otomatis meneruskan `/api/*` ke sana (panduan lama tetap berlaku).
