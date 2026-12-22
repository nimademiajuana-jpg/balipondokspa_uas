param(
  [string]$ApiUrl,

  [string]$WebUrl = "https://balipondokspaubud.vercel.app"
)

$ErrorActionPreference = "Stop"
$WebUrl = $WebUrl.TrimEnd("/")
if ([string]::IsNullOrWhiteSpace($ApiUrl)) {
  # Default: API berjalan di origin yang sama dengan web (route handler Vercel).
  $ApiUrl = $WebUrl
} else {
  $ApiUrl = $ApiUrl.TrimEnd("/")
}

$failed = $false

function Pass([string]$message) {
  Write-Host "[OK]   $message" -ForegroundColor Green
}

function Fail([string]$message) {
  Write-Host "[GAGAL] $message" -ForegroundColor Red
  $script:failed = $true
}

function Warn([string]$message) {
  Write-Host "[INFO] $message" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Memeriksa API langsung: $ApiUrl" -ForegroundColor Cyan
try {
  $health = Invoke-RestMethod -Uri "$ApiUrl/api/health" -TimeoutSec 30
  if ($health.ok -eq $true -and $health.database -eq "up") {
    Pass "API hidup dan database terhubung."
  } else {
    Fail "API merespons tetapi database belum siap: $($health | ConvertTo-Json -Compress)"
  }
} catch {
  Fail "API tidak bisa diakses di $ApiUrl/api/health. $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Memeriksa frontend Vercel: $WebUrl" -ForegroundColor Cyan
try {
  $login = Invoke-WebRequest -Uri "$WebUrl/masuk" -UseBasicParsing -TimeoutSec 30
  if ($login.StatusCode -eq 200) {
    Pass "Halaman /masuk merespons 200."
  } else {
    Fail "Halaman /masuk merespons status $($login.StatusCode)."
  }

  if ($login.Content -match "Mode demo") {
    Warn "Frontend masih MODE DEMO. Set DATABASE_URL (dan hapus API_URL) di Vercel lalu redeploy."
  } else {
    Pass "Frontend tidak menampilkan banner mode demo."
  }
} catch {
  Fail "Frontend tidak bisa diakses. $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Memeriksa proxy /api dari Vercel" -ForegroundColor Cyan
try {
  $proxy = Invoke-RestMethod -Uri "$WebUrl/api/health" -TimeoutSec 30
  if ($proxy.ok -eq $true -and $proxy.database -eq "up") {
    Pass "Route API di domain web berfungsi dan database terhubung."
  } else {
    Fail "Proxy /api merespons, tetapi health tidak valid: $($proxy | ConvertTo-Json -Compress)"
  }
} catch {
  Fail "Proxy /api gagal. Pastikan DATABASE_URL di Vercel benar lalu redeploy. $($_.Exception.Message)"
}

Write-Host ""
if ($failed) {
  Write-Host "Hasil: ADA LANGKAH YANG BELUM BERES." -ForegroundColor Red
  exit 1
}

Write-Host "Hasil: SEMUA PEMERIKSAAN LULUS." -ForegroundColor Green
Write-Host "Situs siap dipakai multi-pengguna: $WebUrl"
exit 0
