"use client";

import { useEffect } from "react";
import { translateFor } from "@/lib/i18n";

/**
 * Safety net for strings that are rendered from data or third-party helpers.
 * Primary UI copy uses t() directly; this component translates remaining text
 * nodes and common attributes when English is active, and keeps watching for
 * React updates. It never touches input values or user-entered content via
 * attributes other than labels/placeholders.
 */
export function AutoTranslate() {
  useEffect(() => {
    const cookieEn =
      typeof document !== "undefined" &&
      document.cookie.split("; ").some((row) => row === "bps_lang=en");
    const globalEn = typeof window !== "undefined" && window.__BPS_LANG__ === "en";
    if (!cookieEn && !globalEn) return;

    const patterns: { re: RegExp; replace: (m: RegExpMatchArray) => string }[] = [
      { re: /^(\d+) reservasi$/, replace: (m) => `${m[1]} bookings` },
      { re: /^(\d+) reservasi · (\d+) menunggu$/, replace: (m) => `${m[1]} bookings · ${m[2]} pending` },
      { re: /^(\d+) tamu$/, replace: (m) => `${m[1]} guests` },
      { re: /^(\d+) orang$/, replace: (m) => `${m[1]} guests` },
      { re: /^(\d+) menit$/, replace: (m) => `${m[1]} minutes` },
      { re: /^1 terapis$/, replace: () => `1 therapist` },
      { re: /^1 layanan$/, replace: () => `1 service` },
      { re: /^(\d+) layanan$/, replace: (m) => `${m[1]} services` },
      { re: /^(\d+) dikonfirmasi$/, replace: (m) => `${m[1]} confirmed` },
      { re: /^Bulan ini (Rp.+)$/, replace: (m) => `This month ${m[1]}` },
      { re: /^1 bookings today are still pending confirmation$/, replace: () => `1 booking today is still pending confirmation` },
      { re: /^(\d+) bookings today are still pending confirmation$/, replace: (m) => `${m[1]} bookings today are still pending confirmation` },
      { re: /^Buka setiap hari (.+) WITA$/, replace: (m) => `Open daily ${m[1]} WITA` },
      { re: /^(\d+) terapis$/, replace: (m) => `${m[1]} therapists` },
      { re: /^1 tamu$/, replace: () => `1 guest` },
      { re: /^1 reservasi$/, replace: () => `1 booking` },
      { re: /^1 menit$/, replace: () => `1 minute` },
      { re: /^(\d+)\/(\d+) terapis dipilih$/, replace: (m) => `${m[1]}/${m[2]} therapists selected` },
      { re: /^(\d+) reservasi hari ini masih menunggu konfirmasi$/, replace: (m) => `${m[1]} bookings today are still pending confirmation` },
      { re: /^Menampilkan (\d+)–(\d+) dari (\d+)$/, replace: (m) => `Showing ${m[1]}–${m[2]} of ${m[3]}` },
      { re: /^Halaman (\d+) \/ (\d+)$/, replace: (m) => `Page ${m[1]} / ${m[2]}` },
      { re: /^(\d+) menunggu · (\d+) dikonfirmasi$/, replace: (m) => `${m[1]} pending · ${m[2]} confirmed` },
      { re: /^(\d+) dari (\d+) tempat perawatan terpakai$/, replace: (m) => `${m[1]} of ${m[2]} treatment rooms in use` },
      { re: /^(\d+) dari (\d+) tempat perawatan tersedia$/, replace: (m) => `${m[1]} of ${m[2]} treatment rooms available` },
      { re: /^(\d+) dari (\d+) tempat perawatan$/, replace: (m) => `${m[1]} of ${m[2]} treatment rooms` },
      { re: /^Saat ini ([\d:.]+) WITA$/, replace: (m) => `Now ${m[1]} WITA` },
      { re: /^(\d+) terapis aktif$/, replace: (m) => `${m[1]} active therapists` },
      { re: /^(\d+) member · (\d+) tamu tanpa akun$/, replace: (m) => `${m[1]} members · ${m[2]} guests without accounts` },
      { re: /^(\d+) hasil pencarian$/, replace: (m) => `${m[1]} results` },
      { re: /^(\d+) reservasi$/, replace: (m) => `${m[1]} bookings` },
      { re: /^Tertinggi · (.+)$/, replace: (m) => `Highest · ${m[1]}` },
      { re: /^(\d+) transaksi lunas tercatat$/, replace: (m) => `${m[1]} paid transactions recorded` },
      { re: /^(\d+) reservasi aktif, termasuk yang belum lunas$/, replace: (m) => `${m[1]} active bookings, including unpaid` },
      { re: /^(\d+) reservasi aktif menunggu pembayaran$/, replace: (m) => `${m[1]} active bookings awaiting payment` },
      { re: /^(\d+) layanan selesai · (\d+) batal\/ditolak$/, replace: (m) => `${m[1]} services completed · ${m[2]} cancelled/rejected` },
      { re: /^Ringkasan (\d+) tempat perawatan aktif$/, replace: (m) => `Summary of ${m[1]} active treatment rooms` },
      { re: /^(\d+) reservasi · (\d+) Menunggu Konfirmasi$/, replace: (m) => `${m[1]} bookings · ${m[2]} pending confirmation` },
      { re: /^Daftar tempat perawatan \((\d+)\)$/, replace: (m) => `Treatment room list (${m[1]})` },
      { re: /^Sudah Dibayar \((\d+)\)$/, replace: (m) => `Paid (${m[1]})` },
      { re: /^Lunas \((\d+)\)$/, replace: (m) => `Paid (${m[1]})` },
      { re: /^Belum Dibayar \((\d+)\)$/, replace: (m) => `Unpaid (${m[1]})` },
      // Composed phrases rendered as one template literal.
      { re: /^(\d+) menunggu konfirmasi · (\d+) belum dibayar$/, replace: (m) => `${m[1]} awaiting confirmation · ${m[2]} unpaid` },
      { re: /^(\d+) menunggu konfirmasi · (\d+) menunggu pembayaran$/, replace: (m) => `${m[1]} awaiting confirmation · ${m[2]} awaiting payment` },
      { re: /^(\d+) transaksi Sudah Dibayar tercatat$/, replace: (m) => `${m[1]} paid transactions recorded` },
      { re: /^(\d+) reservasi aktif belum dibayar$/, replace: (m) => `${m[1]} active bookings unpaid` },
      { re: /^Total (Rp.+) yang belum dibayar\.$/, replace: (m) => `Total ${m[1]} unpaid.` },
      { re: /^Bulan ini total (Rp.+)$/, replace: (m) => `This month total ${m[1]}` },
      { re: /^Dari (\d+) reservasi yang dijadwalkan hari ini\.$/, replace: (m) => `From ${m[1]} ${m[1] === "1" ? "booking" : "bookings"} scheduled today.` },
      { re: /^Reservasi menunggu konfirmasi \((\d+)\)$/, replace: (m) => `Bookings awaiting confirmation (${m[1]})` },
      { re: /^Pembayaran perlu diperiksa \((\d+)\)$/, replace: (m) => `Payments to review (${m[1]})` },
      { re: /^Total (Rp.+) belum tercatat lunas\.$/, replace: (m) => `Total ${m[1]} not yet marked paid.` },
      { re: /^Jadwal hari ini \((\d+)\)$/, replace: (m) => `Today's schedule (${m[1]})` },
      { re: /^Daftar terapis \((\d+)\)$/, replace: (m) => `Therapist list (${m[1]})` },
      { re: /^Daftar layanan \((\d+)\)$/, replace: (m) => `Service list (${m[1]})` },
      { re: /^Setiap hari · (.+)$/, replace: (m) => `Every day · ${m[1]}` },
      { re: /^Perlu konfirmasi · (\d+)$/, replace: (m) => `Needs confirmation · ${m[1]}` },
      { re: /^Menampilkan (.+) · (\d+) reservasi$/, replace: (m) => `Showing ${m[1]} · ${m[2]} bookings` },
      { re: /^(\d+) tamu pada hasil filter$/, replace: (m) => `${m[1]} guests in this filter` },
      { re: /^Detail reservasi \((\d+)\)$/, replace: (m) => `Booking details (${m[1]})` },
      { re: /^(.+) · 1 tamu$/, replace: (m) => `${m[1]} · 1 guest` },
      { re: /^(.+) · (\d+) tamu$/, replace: (m) => `${m[1]} · ${m[2]} guests` },
      { re: /^(\d+) dari (\d+)$/, replace: (m) => `${m[1]} of ${m[2]}` },
      { re: /^Status pratinjau pada pukul (.+) WITA\. Pilih jam reservasi untuk melihat status tempat perawatan tepat pada jam yang Anda pilih\.$/, replace: (m) => `Preview status at ${m[1]} WITA. Select a booking time to see treatment room status at your chosen time.` },
      { re: /^Riwayat transaksi \((\d+)\)$/, replace: (m) => `Transaction history (${m[1]})` },
      { re: /^Nonaktifkan (.+)$/, replace: (m) => `Deactivate ${m[1]}` },
      { re: /^Tambah cuti (.+)$/, replace: (m) => `Add leave for ${m[1]}` },
      { re: /^Notifikasi, (\d+) belum dibaca$/, replace: (m) => `Notifications, ${m[1]} unread` },
      { re: /^Ubah (.+)$/, replace: (m) => `Edit ${m[1]}` },
    ];

    const weekdays: Record<string, string> = {
      Senin: "Monday", Selasa: "Tuesday", Rabu: "Wednesday", Kamis: "Thursday",
      Jumat: "Friday", Sabtu: "Saturday", Minggu: "Sunday",
      Sen: "Mon", Sel: "Tue", Rab: "Wed", Kam: "Thu", Jum: "Fri", Sab: "Sat", Min: "Sun",
    };
    const months: Record<string, string> = {
      Januari: "January", Februari: "February", Maret: "March", April: "April",
      Mei: "May", Juni: "June", Juli: "July", Agustus: "August",
      September: "September", Oktober: "October", November: "November", Desember: "December",
      Jan: "Jan", Feb: "Feb", Mar: "Mar", Apr: "Apr", Jun: "Jun", Jul: "Jul",
      Agu: "Aug", Okt: "Oct", Des: "Dec",
    };

    function localize(text: string) {
      let out = text;
      for (const [id, en] of Object.entries(weekdays)) {
        out = out.replace(new RegExp(`\\b${id}\\b`, "g"), en);
      }
      for (const [id, en] of Object.entries(months)) {
        out = out.replace(new RegExp(`\\b${id}\\b`, "g"), en);
      }
      out = out.replace(/Rp(\d{1,3}(?:\.\d{3})+)/g, (_, number: string) => `Rp${number.replaceAll(".", ",")}`);
      out = out.replace(/\b(\d+)\s*jam\b/g, (_, h) => `${h} hr`);
      out = out.replace(/\b(\d+)\s*mnt\b/g, (_, m) => `${m} min`);
      out = out.replace(/\bhari ini\b/g, "today").replace(/\bbesok\b/g, "tomorrow");
      // Status & label yang muncul di dalam kalimat dinamis.
      out = out.replace(/\bMenunggu Konfirmasi\b/g, "Pending confirmation");
      out = out.replace(/\bMenunggu Pembayaran\b/g, "Pending payment");
      out = out.replace(/\bTerkonfirmasi\./g, "Confirmed.");
      out = out.replace(/\bDikonfirmasi\./g, "Confirmed.");
      out = out.replace(/\bLayanan Selesai\b/g, "Service Completed");
      out = out.replace(/\bLayanan selesai\b/g, "Service completed");
      out = out.replace(/\bSudah Dibayar\b/g, "Paid");
      out = out.replace(/\bBelum Dibayar\b/g, "Unpaid");
      out = out.replace(/\bDitolak\b/g, "Rejected");
      out = out.replace(/\bDibatalkan\b/g, "Cancelled");
      out = out.replace(/\bTerkonfirmasi\b/g, "Confirmed");
      out = out.replace(/\bStatus pembayaran:/g, "Payment status:");
      out = out.replace(/\bStatus reservasi:/g, "Reservation status:");
      out = out.replace(/\bKewarganegaraan\b/g, "Nationality");
      out = out.replace(/\bTempat perawatan\b/g, "Treatment room");
      out = out.replace(/\btempat perawatan\b/g, "treatment room");
      out = out.replace(/\bTerapis:/g, "Therapists:");
      out = out.replace(/\bAlasan:\s*/g, "Reason: ");
      out = out.replace(/\bmenunggu konfirmasi\b/g, "awaiting confirmation");
      out = out.replace(/\bmenunggu pembayaran\b/g, "awaiting payment");
      out = out.replace(/\bmenunggu\b/g, "pending");
      out = out.replace(/\btelah dikonfirmasi\b/g, "has been confirmed");
      out = out.replace(/\bTerapis dan tempat perawatan sudah ditetapkan\./g, "Therapist and treatment room have been assigned.");
      out = out.replace(/\bbelum tercatat lunas\b/g, "not yet marked paid");
      out = out.replace(/\bjeda antar perawatan\b/g, "buffer between treatments");
      out = out.replace(/\btamu pada hasil filter\b/g, "guests in this filter");
      out = out.replace(/\btransaksi lunas tercatat\b/g, "paid transactions recorded");
      out = out.replace(/\btempat perawatan aktif\b/g, "active treatment rooms");
      out = out.replace(/\bpembayaran dari reservasi terkonfirmasi\b/g, "payment from confirmed bookings");
      out = out.replace(/\btamu tanpa akun\b/g, "guests without accounts");
      out = out.replace(/\bSetiap hari\b/g, "Every day");
      out = out.replace(/\bper orang\b/g, "per person");
      out = out.replace(/\bjam operasional\b/g, "operating hours");
      out = out.replace(/\bmenit\b/g, "minutes");
      // Kalimat dinamis (detail reservasi & halaman lacak).
      out = out.replace(/Reservasi Anda sudah dikonfirmasi admin untuk/g, "Your booking has been confirmed by admin for");
      out = out.replace(/Reservasi belum dapat dikonfirmasi\./g, "Booking cannot be confirmed yet.");
      out = out.replace(/Reservasi Anda belum dikonfirmasi admin\. Admin akan memeriksa ketersediaan terapis dan tempat perawatan, lalu memperbarui status\./g, "Your booking has not been confirmed by admin yet. Admin will check therapist and treatment room availability, then update the status.");
      out = out.replace(/\bakan ditetapkan\b/g, "to be assigned");
      out = out.replace(/\bbelum ditetapkan\b/g, "not set yet");
      out = out.replace(/\bbelum diatur\b/g, "not set yet");
      out = out.replace(/\bbelum ditugaskan\b/g, "not yet assigned");
      out = out.replace(/\btidak disebutkan\b/g, "not specified");
      out = out.replace(/\bDaftar jadwal\b/g, "Schedule list");
      out = out.replace(/\btertinggi\b/g, "highest");
      out = out.replace(/\b(\d+)\s+reservasi\b/g, "$1 bookings");
      // Pratinjau pesan WhatsApp.
      out = out.replace(/^Ubah /, "Edit ");
      out = out.replace(/^Halo, /, "Hello, ");
      out = out.replace(/^Halo /m, "Hello ");
      out = out.replace(/berikut konfirmasi reservasi Anda di/g, "here is your booking confirmation at");
      out = out.replace(/Kode reservasi:/g, "Booking code:");
      out = out.replace(/^Tanggal:/m, "Date:");
      out = out.replace(/^Jam:/m, "Time:");
      out = out.replace(/^Jumlah tamu:/m, "Guests:");
      out = out.replace(/^Catatan:/m, "Notes:");
      out = out.replace(/^Pembayaran:/m, "Payment:");
      out = out.replace(/\(dibayar di lokasi\)/g, "(paid on site)");
      return out;
    }

    // Teks JSX sering dipecah menjadi beberapa text node, mis. {n} + " tamu".
    // Tangani akhiran satuan yang didahului angka agar tetap diterjemahkan.
    const fragmentWords: Record<string, [string, string]> = {
      "tamu tanpa akun": ["guest without account", "guests without accounts"],
      tamu: ["guest", "guests"],
      orang: ["guest", "guests"],
      terapis: ["therapist", "therapists"],
      reservasi: ["booking", "bookings"],
      layanan: ["service", "services"],
      menit: ["minute", "minutes"],
      mnt: ["min", "min"],
      menunggu: ["pending", "pending"],
      hari: ["day", "days"],
      member: ["member", "members"],
      dari: ["of", "of"],
      of: ["of", "of"],
    };

    // Satuan yang sudah diterjemahkan juga harus bisa dikenali ulang: React
    // dapat mengubah angka ({n}) tanpa menyentuh node satuan, sehingga bentuk
    // tunggal/jamak perlu disinkronkan lagi.
    function unitFor(word: string): [string, string] | null {
      const key = word.toLowerCase();
      if (fragmentWords[key]) return fragmentWords[key];
      for (const pair of Object.values(fragmentWords)) {
        if (pair[0].toLowerCase() === key || pair[1].toLowerCase() === key) return pair;
      }
      return null;
    }

    function translateFragment(node: Text): boolean {
      const raw = node.nodeValue ?? "";
      const match = raw.match(
        /^(\s+)(tamu tanpa akun|guests without accounts|guest without account|tamu|orang|terapis|therapist|therapists|reservasi|booking|bookings|layanan|service|services|menit|mnt|minute|minutes|menunggu|pending|hari|day|days|member|members|guest|guests|dari|of)(\s*·\s*|\s*)$/i,
      );
      if (!match) return false;
      // React menambahkan node komentar (<!-- -->) di antara ekspresi dan
      // teks statis, jadi lewati komentar saat mencari angka sebelumnya.
      let prev = node.previousSibling;
      while (prev && prev.nodeType === Node.COMMENT_NODE) prev = prev.previousSibling;
      if (!prev || prev.nodeType !== Node.TEXT_NODE) return false;
      const number = (prev.nodeValue ?? "").trim();
      if (!/^\d+$/.test(number)) return false;
      const pair = unitFor(match[2]);
      if (!pair) return false;
      const word = Number(number) === 1 ? pair[0] : pair[1];
      node.nodeValue = `${match[1]}${word}${match[3] ?? ""}`;
      return true;
    }

    function convert(text: string): string | null {
      const trimmed = text.trim();
      if (!trimmed) return null;
      const collapsed = trimmed.replace(/\s+/g, " ");
      const direct = translateFor("en", collapsed);
      if (direct !== collapsed) return text.replace(trimmed, direct);
      for (const pattern of patterns) {
        const match = trimmed.match(pattern.re);
        if (match) {
          // localize() juga merapikan format Rupiah (titik → koma) pada
          // hasil pola, mis. "Rp2.250.000" menjadi "Rp2,250,000".
          const replaced = localize(pattern.replace(match));
          if (replaced !== trimmed) return text.replace(trimmed, replaced);
        }
      }
      const localized = localize(text);
      if (localized !== text) return localized;
      return null;
    }

    function translateTextNode(node: Text) {
      if (translateFragment(node)) return;
      const next = convert(node.nodeValue ?? "");
      if (next !== null && next !== node.nodeValue) node.nodeValue = next;
    }

    function translateAttributes(element: Element) {
      for (const attr of ["placeholder", "title", "aria-label", "alt"]) {
        const value = element.getAttribute(attr);
        if (!value) continue;
        const next = convert(value);
        if (next !== null) element.setAttribute(attr, next);
      }
    }

    function walk(root: Node) {
      if (root.nodeType === Node.TEXT_NODE) {
        translateTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const element = root as Element;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)) {
        // Kolom input tidak diterjemahkan isinya, tetapi placeholder/label
        // aksesibilitasnya perlu mengikuti bahasa aktif.
        translateAttributes(element);
        return;
      }
      if (["SCRIPT", "STYLE", "CODE", "PRE"].includes(element.tagName)) {
        return;
      }
      translateAttributes(element);
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        translateTextNode(current as Text);
        current = walker.nextNode();
      }
      element.querySelectorAll("*").forEach((child) => {
        if (!["SCRIPT", "STYLE", "CODE", "PRE"].includes(child.tagName)) {
          translateAttributes(child);
        }
      });
    }

    let scheduled = false;
    const observer = new MutationObserver((mutations) => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        for (const mutation of mutations) {
          if (mutation.type === "childList") {
            mutation.addedNodes.forEach((node) => walk(node));
          } else if (mutation.type === "characterData" && mutation.target.nodeType === Node.TEXT_NODE) {
            const node = mutation.target as Text;
            translateTextNode(node);
            // Angka dinamis ({n}) berubah tanpa menyentuh node satuan di
            // sebelahnya, jadi sinkronkan ulang seluruh induknya.
            if (/^\s*\d+\s*$/.test(node.nodeValue ?? "") && node.parentElement) {
              walk(node.parentElement);
            }
          } else if (mutation.type === "attributes" && mutation.target.nodeType === Node.ELEMENT_NODE) {
            translateAttributes(mutation.target as Element);
          }
        }
      });
    });

    // Wait for React hydration to finish before touching text nodes, otherwise
    // the DOM would differ from the client tree and cause hydration warnings.
    const timer = window.setTimeout(() => {
      walk(document.body);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["placeholder", "title", "aria-label", "alt"],
      });
    }, 700);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return null;
}
