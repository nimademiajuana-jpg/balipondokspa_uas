import type { Metadata } from "next";
import { BedsPage } from "@/components/admin/beds-page";

export const metadata: Metadata = { title: "Tempat perawatan" };

export default function AdminBedsRoute() {
  return <BedsPage />;
}
