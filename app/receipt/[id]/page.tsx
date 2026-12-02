import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Attribution } from "@/components/attribution";
import { ReceiptActions } from "@/components/receipt-actions";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getInvoice, toPublicInvoice, type Invoice } from "@/lib/db";
import { explorerTxUrl, formatFiat, formatUnitRate, formatWhen, networkLabel, shortenAddress } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) return { title: "Receipt" };
  return { title: `Receipt · ${invoice.merchantName}` };
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const record = getInvoice(id);
  if (!record) notFound();
  const invoice = toPublicInvoice(record);
  const amount = formatFiat(invoice.amountFiat, invoice.currency);
  const rate = rateLabel(record);

  if (invoice.status !== "paid") {
    return (
      <>
        <SiteHeader quiet />
        <main className="pay-layout">
          <section className="card stack">
            <h1 className="bill-title">This bill is not paid yet.</h1>
            <p className="muted">
              {invoice.merchantName} is waiting for {amount} for {invoice.title}.
            </p>
            <Link className="button" href={`/pay/${invoice.id}`}>
              Go to the payment page
            </Link>
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <SiteHeader quiet />
      <main className="pay-layout">
        <article className="receipt">
          <header>
            <div>KoboTill</div>
            <p className="stamp">PAID</p>
            <h1 className="bill-title">{invoice.merchantName}</h1>
            <p className="muted">{invoice.title}</p>
          </header>
          <dl>
            <div>
              <dt>Bill</dt>
              <dd>{amount}</dd>
            </div>
            <div>
              <dt>Paid with</dt>
              <dd>
                {invoice.paidAmount} {invoice.paidSymbol}
              </dd>
            </div>
            {rate ? (
              <div>
                <dt>Rate</dt>
                <dd>{rate}</dd>
              </div>
            ) : null}
            <div>
              <dt>Naira recorded</dt>
              <dd>{invoice.paidNgnValue ? formatFiat(invoice.paidNgnValue, "NGN") : "—"}</dd>
            </div>
            <div>
              <dt>Dollar value</dt>
              <dd>{invoice.paidUsdValue ? formatFiat(invoice.paidUsdValue, "USD") : "—"}</dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>{invoice.paidAt ? formatWhen(invoice.paidAt) : "—"}</dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>{networkLabel(invoice.cluster)}</dd>
            </div>
          </dl>
          <p className="muted">
            {invoice.paidSettlement === "usdc_swap"
              ? "The coin was switched into USDC for the shop."
              : "The shop received this coin."}{" "}
            The coin amount included a 0.5% cushion so a small price move still covered the bill.
          </p>
          {invoice.signature ? (
            <p>
              <a href={explorerTxUrl(invoice.signature, invoice.cluster)} target="_blank" rel="noopener noreferrer">
                View the payment record ({shortenAddress(invoice.signature, 6, 6)})
              </a>
            </p>
          ) : null}
          <Attribution />
        </article>
        <ReceiptActions title={`Receipt from ${invoice.merchantName}`} />
      </main>
      <SiteFooter />
    </>
  );
}

function rateLabel(invoice: Invoice): string | null {
  if (invoice.status !== "paid" || !invoice.paidSymbol || !invoice.paidAmount) return null;
  if (invoice.lockPriceFiat && invoice.lockSymbol === invoice.paidSymbol) {
    return formatUnitRate(invoice.lockPriceFiat, invoice.currency, invoice.paidSymbol);
  }
  const tokens = Number(invoice.paidAmount);
  const fiat = Number(invoice.amountFiat);
  if (!(tokens > 0) || !(fiat > 0)) return null;
  return formatUnitRate(fiat / tokens, invoice.currency, invoice.paidSymbol);
}
