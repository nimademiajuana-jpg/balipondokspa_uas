# Deploy API Express ke Render + PostgreSQL

Web tetap di Vercel. Yang dipindahkan ke Render hanya **API Express**.
Database tetap PostgreSQL (Railway, Supabase, Neon, atau provider lain).

```
Vercel (web) -> Render (API Express) -> PostgreSQL
```

> File `railway.json` tidak dipakai saat memakai Render. Render memakai
> `render.yaml`.

---

## 1. Siapkan connection string PostgreSQL

Pilih salah satu:

### A. PostgreSQL masih di Railway

1. Buka service PostgreSQL di Railway.
2. **Settings -> Networking -> Public Networking** -> **Generate** TCP Proxy.
3. Buka tab **Variables** service PostgreSQL, copy nilai `DATABASE_PUBLIC_URL`
   (bukan `DATABASE_URL` yang internal).
4. Bentuknya kira-kira:

   ```text
   postgresql://postgres:PASSWORD@containers-us-west-xxx.railway.app:12345/railway
   ```

### B. PostgreSQL di Supabase

1. Supabase -> **Connect** -> **Session pooler** (port `5432`).
2. Copy connection string, ganti password, tambahkan `?sslmode=require`.

   ```text
   postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```

Simpan connection string ini untuk langkah Render.

---

## 2. Deploy lewat Render Blueprint

1. Buka <https://dashboard.render.com> dan login dengan GitHub.
2. **New** -> **Blueprint**.
3. Pilih repo `nimademiajuana-jpg/balipondokspa_uas`.
4. Render membaca `render.yaml` dan menampilkan service
   **bali-pondok-spa-api**.
5. Saat diminta, isi secret:

   ```env
   DATABASE_URL=<connection string PostgreSQL dari langkah 1>
   ```

6. Klik **Apply** / **Deploy Blueprint**.
7. Tunggu build dan deploy selesai.

Pengaturan yang sudah otomatis dari `render.yaml`:

| Setting | Nilai |
|---|---|
| Runtime | Docker |
| Dockerfile | `./Dockerfile.api` |
| Build context | repo root |
| Plan | Free |
| Region | Singapore |
| Health check | `/api/health` |
| Start command | `npm run db:push && node dist/index.js` |
| `SESSION_SECRET` | digenerate otomatis oleh Render |

`PORT` **tidak perlu diisi**. Render memberikan nilainya otomatis dan aplikasi
sudah membaca `process.env.PORT`.

---

## 3. Cek API

Buka:

```text
https://<nama-service>.onrender.com/api/health
```

Harus muncul:

```json
{"ok":true,"service":"bali-pondok-spa-api","database":"up"}
```

Kalau `503`: `DATABASE_URL` salah atau PostgreSQL belum bisa diakses dari luar.
Kalau build gagal: buka **Logs** service di Render.

---

## 4. Buat admin produksi

Di Render -> service API -> **Environment** -> tambahkan sementara:

```env
ADMIN_EMAIL=admin@domainanda.com
ADMIN_PASSWORD=password-kuat-minimal-10-karakter
ADMIN_NAME=Admin Bali Pondok Spa
```

Lalu buka **Shell** service (atau jalankan dari lokal dengan `DATABASE_URL`
yang sama):

```bash
npm run db:seed:production
```

Setelah berhasil, hapus `ADMIN_PASSWORD` dari Render.

---

## 5. Hubungkan Vercel ke Render

1. Vercel -> project `bali_pondok_spa_ubud` -> **Settings** ->
   **Environment Variables**.
2. Set:

   ```env
   API_URL=https://<nama-service>.onrender.com
   ```

3. **Deployments** -> **Redeploy** tanpa cache.

Banner “Mode demo” harus hilang. Setelah itu data dari semua perangkat
tersimpan di PostgreSQL yang sama.

---

## 6. Verifikasi

```powershell
.\scripts\check-deploy.ps1 -ApiUrl "https://<nama-service>.onrender.com" -WebUrl "https://balipondokspaubud.vercel.app"
```

---

## Catatan Render free

- Service tidur setelah sekitar 15 menit tanpa trafik.
- Request pertama setelah tidur bisa memakan 30–60 detik.
- Buka `/api/health` beberapa menit sebelum presentasi agar service “bangun”.
- Data tidak hilang saat tidur/restart karena tersimpan di PostgreSQL.
- Free plan cocok untuk demo/UAS, bukan untuk produksi ramai.
