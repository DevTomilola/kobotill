import type { Metadata } from "next";
import { SalesLog } from "@/components/sales-log";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

export const metadata: Metadata = { title: "Sales", robots: { index: false } };

export default function SalesPage() {
  return (
    <>
      <SiteHeader />
      <main className="pay-layout">
        <SalesLog />
      </main>
      <SiteFooter />
    </>
  );
}
