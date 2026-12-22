import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getMe, getPublicSettings, isApiReachable } from "@/lib/server";
import { isDemoMode } from "@/lib/demo-mode";
import { t } from "@/lib/i18n";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([getMe(), getPublicSettings()]);
  const apiOnline = isApiReachable();
  const demo = isDemoMode();
  const hours = `${String(Math.floor(settings.openMinute / 60)).padStart(2, "0")}.${String(
    settings.openMinute % 60,
  ).padStart(2, "0")}–${String(Math.floor(settings.closeMinute / 60)).padStart(2, "0")}.${String(
    settings.closeMinute % 60,
  ).padStart(2, "0")}`;
  return (
    <div className="flex min-h-screen flex-col">
      {demo ? (
        <div role="status" className="border-b border-accent/40 bg-accent-soft px-4 py-2 text-center text-[12px] leading-relaxed text-brand">
          {t("Mode demo: data disimpan di browser ini dan tidak terhubung ke server.")}
        </div>
      ) : null}
      {!apiOnline ? (
        <div role="status" className="border-b border-warning/30 bg-warning-soft px-4 py-2 text-center text-[12px] leading-relaxed text-[#6f5310]">
          {t("Server reservasi belum tersambung. Reservasi, login, dan data layanan sementara tidak tersedia. Silakan hubungi admin spa.")}
        </div>
      ) : null}
      <SiteHeader user={user} hours={hours} email={settings.email} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={settings} />
    </div>
  );
}
