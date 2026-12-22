import "dotenv/config";
import { randomInt } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

/**
 * Membuat / memperbarui satu akun admin tanpa menyentuh data lain.
 *
 * Pemakaian:
 *   npm run db:create-admin -- admin@balipondokspa.com
 *   npm run db:create-admin -- admin@balipondokspa.com "Nama Admin"
 *
 * - Password dibuat acak kuat (20 karakter, ada huruf besar/kecil, angka, simbol)
 *   dan hanya ditampilkan sekali di terminal. Tidak pernah disimpan di file.
 * - Jika ingin memakai password sendiri, set env ADMIN_PASSWORD (min. 12 karakter).
 * - Jika email sudah ada, password di-hash ulang dan role dipastikan ADMIN.
 *   Akun lain, reservasi, layanan, dan pengaturan tidak diubah.
 */

const prisma = new PrismaClient();

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGIT = "23456789";
const SYMBOL = "!@#$%^&*-_=+?";
const ALL = UPPER + LOWER + DIGIT + SYMBOL;

function pick(chars: string) {
  return chars[randomInt(0, chars.length)];
}

function generatePassword(length = 20) {
  const needed = [pick(UPPER), pick(LOWER), pick(DIGIT), pick(SYMBOL)];
  const rest = Array.from({ length: Math.max(length, 12) - needed.length }, () => pick(ALL));
  const chars = [...needed, ...rest];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function main() {
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const adminEmail = (args[0] ?? "admin@balipondokspa.com").trim().toLowerCase();
  const adminName = (args[1] ?? "Administrator").trim() || "Administrator";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("Format email admin tidak valid.");
  }

  const provided = process.env.ADMIN_PASSWORD;
  if (provided !== undefined && provided.length < 12) {
    throw new Error("ADMIN_PASSWORD minimal 12 karakter.");
  }
  const generated = provided === undefined;
  const password = provided ?? generatePassword(20);
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  let userId: string;
  if (existing) {
    const user = await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, role: "ADMIN", isActive: true },
    });
    userId = user.id;
  } else {
    const user = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        name: adminName,
        role: "ADMIN",
        isActive: true,
      },
    });
    userId = user.id;
  }

  console.log(existing ? "Akun admin diperbarui (password baru, role ADMIN)." : "Akun admin baru dibuat.");
  console.log(`  ID    : ${userId}`);
  console.log(`  Email : ${adminEmail}`);
  if (generated) {
    console.log(`  Password: ${password}`);
    console.log("  Simpan password ini sekarang. Password tidak disimpan di file mana pun.");
  } else {
    console.log("  Password: (diambil dari env ADMIN_PASSWORD, tidak ditampilkan)");
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
