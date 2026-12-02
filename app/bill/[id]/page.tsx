import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BillPanel } from "@/components/bill-panel";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getInvoice, toPublicInvoice } from "@/lib/db";
import { formatFiat } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) return { title: "Bill not found" };
  return { title: `${formatFiat(invoice.amountFiat, invoice.currency)} · ${invoice.title}` };
}

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) notFound();
  return (
    <>
      <SiteHeader />
      <main className="pay-layout">
        <BillPanel initial={toPublicInvoice(invoice)} />
      </main>
      <SiteFooter />
    </>
  );
}
