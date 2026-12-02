import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PayCheckout } from "@/components/pay-checkout";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { browserRpcUrl } from "@/lib/config";
import { getInvoice, toPublicInvoice } from "@/lib/db";
import { formatFiat } from "@/lib/format";
import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const invoice = getInvoice(id);
  const origin = await requestOrigin();
  if (!invoice) return { title: "Bill not found" };
  const amount = formatFiat(invoice.amountFiat, invoice.currency);
  const title = `Pay ${amount} to ${invoice.merchantName}`;
  const description = `${invoice.title}. Open this link to see the amount, then pay from your wallet.`;
  return {
    metadataBase: new URL(origin),
    title,
    description,
    openGraph: { title, description, url: `${origin}/pay/${id}`, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) notFound();
  const pub = toPublicInvoice(invoice);
  return (
    <>
      <SiteHeader quiet />
      <main className="pay-layout">
        <PayCheckout invoice={pub} endpoint={browserRpcUrl(pub.cluster)} />
      </main>
      <SiteFooter />
    </>
  );
}
