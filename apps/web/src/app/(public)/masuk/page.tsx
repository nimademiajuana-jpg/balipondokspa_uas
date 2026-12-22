import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Clock, ShieldCheck, UserRoundCheck } from "lucide-react";
import { LoginForm } from "@/components/auth-forms";
import { getMe } from "@/lib/server";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [user, params] = await Promise.all([getMe(), searchParams]);
  if (user) redirect(user.role === "ADMIN" ? "/admin" : "/akun");

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:py-16">
      <div className="max-w-sm">
        <Image src="/brand/bali-pondok-spa.png" alt="Bali Pondok Spa" width={768} height={153} className="mb-6 h-14 w-auto" priority />
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{t("Akun")}</p>
        <h1 className="mt-1 text-[32px] leading-tight text-fg">{t("Masuk ke akun Anda")}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          {t("Pelanggan dapat melihat riwayat reservasi dan status pembayaran. Admin menggunakan akun yang sama untuk membuka dashboard operasional.")}
        </p>

        <div className="mt-6 space-y-3 border-t border-line pt-5 text-[12px] leading-relaxed text-muted">
          <p className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t("Jam operasional")} 06.00–23.00 WITA.</p>
          <p className="flex gap-2"><UserRoundCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t("Konfirmasi reservasi dilakukan admin.")}</p>
          <p className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t("Tidak ada akun terapis; terapis adalah data operasional.")}</p>
        </div>

      </div>

      <div className="rounded-lg border border-line bg-surface p-6 sm:p-8">
        <LoginForm next={params.next} />
        <p className="mt-6 border-t border-line pt-4 text-center text-[12px] text-muted">
          {t("Ingin membuat reservasi tanpa akun?")}{" "}
          <Link href="/beranda" className="font-semibold text-brand hover:underline">
            {t("Lihat situs & reservasi sebagai tamu")}
          </Link>
        </p>
      </div>
    </div>
  );
}
