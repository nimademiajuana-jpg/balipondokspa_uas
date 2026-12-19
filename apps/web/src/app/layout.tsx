import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { getLang } from "@/lib/server";
import { AutoTranslate } from "@/components/auto-translate";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
  weight: ["600", "700"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Bali Pondok Spa Ubud — Reservasi Online",
    template: "%s · Bali Pondok Spa",
  },
  description:
    "Reservasi perawatan Bali Pondok Spa Ubud secara online. Pilih treatment, tanggal, dan waktu; admin mengonfirmasi terapis dan tempat perawatan untuk Anda.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={`${playfair.variable} ${jakarta.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__BPS_LANG__ = ${JSON.stringify(lang)};`,
          }}
        />
      </head>
      <body>
        {children}
        <AutoTranslate />
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: "#ffffff",
              border: "1px solid #E5D9C5",
              color: "#2B1D14",
              borderRadius: "8px",
            },
          }}
        />
      </body>
    </html>
  );
}
