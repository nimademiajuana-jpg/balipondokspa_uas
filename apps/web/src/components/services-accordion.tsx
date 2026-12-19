"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Flower2,
  HandHeart,
  Leaf,
  Sparkles,
  Users,
} from "lucide-react";
import { cn, durationLabel, rupiah, serviceDescription } from "@/lib/utils";
import { t } from "@/lib/i18n";
import type { Service } from "@/lib/types";

type Group = {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof HandHeart;
  services: Service[];
};

function groupServices(services: Service[]): Group[] {
  const packages = services.filter((s) => s.category === "PACKAGE");
  const singles = services.filter((s) => s.category !== "PACKAGE");
  const massageNames = ["Balinese Massage", "Aromatherapy Massage", "Deep Tissue Massage", "Stone Massage", "Four Hands"];
  const massage = singles.filter((s) => massageNames.includes(s.name));
  const facial = singles.filter((s) => s.name === "Facial");
  const body = singles.filter(
    (s) => !massageNames.includes(s.name) && s.name !== "Facial",
  );

  return [
    {
      id: "massage",
      title: "Pijat & Massage",
      subtitle: "Pijat tradisional dan terapi tekanan",
      icon: HandHeart,
      services: massage,
    },
    {
      id: "facial",
      title: "Wajah & Kulit",
      subtitle: "Perawatan wajah dan kulit",
      icon: Sparkles,
      services: facial,
    },
    {
      id: "body",
      title: "Tubuh & Relaksasi",
      subtitle: "Lulur, refleksi, dan perawatan tubuh",
      icon: Leaf,
      services: body,
    },
    {
      id: "packages",
      title: "Paket Perawatan",
      subtitle: "Kombinasi treatment dalam satu sesi",
      icon: Flower2,
      services: packages,
    },
  ].filter((group) => group.services.length > 0);
}

export function ServicesAccordion({ services }: { services: Service[] }) {
  const groups = useMemo(() => groupServices(services), [services]);
  // Kelompok pertama terbuka secara bawaan agar pelanggan langsung melihat
  // daftar treatment; tombol kategori di bawah bisa membuka kelompok lain.
  const [open, setOpen] = useState<string | null>(() => groups[0]?.id ?? null);

  if (groups.length === 0) {
    return (
      <p className="rounded-md border border-line bg-surface px-4 py-6 text-sm text-muted">
        {t("Belum ada layanan aktif. Admin dapat menambahkannya dari dashboard.")}
      </p>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t("Kategori layanan")}>
        {groups.map((group) => {
          const expanded = open === group.id;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => setOpen(group.id)}
              aria-pressed={expanded}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                expanded
                  ? "border-brand bg-brand text-white"
                  : "border-line bg-surface text-muted hover:border-brand/40 hover:text-brand",
              )}
            >
              <group.icon className="h-3.5 w-3.5" aria-hidden />
              {t(group.title)}
              <span className={cn("tabular text-[10px] font-normal", expanded ? "text-white/70" : "text-muted/80")}>
                {group.services.length}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-3 sm:grid-cols-2">
        {groups.map((group) => {
          const expanded = open === group.id;
          return (
            <section
              key={group.id}
              id={`layanan-${group.id}`}
              className={cn(
                "scroll-mt-28 overflow-hidden rounded-lg border bg-surface transition-colors",
                expanded ? "border-brand/40 shadow-sm" : "border-line hover:border-line-strong",
              )}
            >
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : group.id)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-3 px-4 py-4 text-left sm:px-5"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition-colors",
                    expanded ? "border-accent/40 bg-accent-soft text-brand" : "border-line bg-bg text-brand",
                  )}
                >
                  <group.icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-[17px] font-semibold leading-tight text-fg">
                    {t(group.title)}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {t(group.subtitle)} · {`${group.services.length} ${t("layanan")}`}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted transition-transform duration-300",
                    expanded ? "rotate-180 text-brand" : "",
                  )}
                  aria-hidden
                />
              </button>

              <div
                className={cn(
                  "grid transition-all duration-300 ease-out",
                  expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="overflow-hidden">
                  <div className="border-t border-line">
                    {group.services.map((service) => (
                      <article
                        key={service.id}
                        className="border-b border-line transition-colors last:border-b-0 hover:bg-bg/60"
                      >
                        <div className="px-4 py-4 sm:px-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-sans text-[14px] font-semibold text-fg">{service.name}</h3>
                                {service.category === "PACKAGE" ? (
                                  <span className="rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-brand">
                                    {t("Paket")}
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                                {serviceDescription(service)}
                              </p>
                            </div>
                            <p className="tabular shrink-0 text-right">
                              <span className="block text-[15px] font-semibold text-fg">{rupiah(service.price)}</span>
                              <span className="block text-[10px] font-normal text-muted">{t("per orang")}</span>
                            </p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                              <Clock className="h-3.5 w-3.5 text-brand" aria-hidden />
                              {durationLabel(service.durationMinutes)}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                              <Users className="h-3.5 w-3.5 text-brand" aria-hidden />
                              {`${service.requiredTherapists} ${t("terapis")}`}
                            </span>
                            <Link
                              href={`/reservasi?service=${service.id}`}
                              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-brand-dark"
                            >
                              {t("Pilih layanan")} <ArrowRight className="h-3 w-3" aria-hidden />
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
