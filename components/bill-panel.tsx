"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QrCard } from "./qr-card";
import { Attribution } from "./attribution";
import { formatFiat, formatWhen, networkLabel } from "@/lib/format";
import type { PublicInvoice } from "@/lib/types";

const KEY = "kobotill.shopKey";

export function BillPanel({ initial }: { initial: PublicInvoice }) {
  const [invoice, setInvoice] = useState(initial);
  const [shopKey, setShopKey] = useState<string | null>(null);
  const [copied, setCopied] = useState<"link" | "key" | null>(null);
  const [solQr, setSolQr] = useState<{ url: string; amount: string; symbol: string; price: string } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [payUrl, setPayUrl] = useState(`/pay/${invoice.id}`);

  useEffect(() => {
    setShopKey(localStorage.getItem(KEY));
    setPayUrl(`${window.location.origin}/pay/${invoice.id}`);
  }, [invoice.id]);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const tick = async () => {
      const response = await fetch(`/api/invoices/${initial.id}/status`);
      if (response.ok) {
        const data = await response.json();
        if (!stop && data.invoice) setInvoice(data.invoice);
      }
      if (!stop) timer = window.setTimeout(tick, 4000);
    };
    tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [initial.id]);

  useEffect(() => {
    let stop = false;
    const arm = async () => {
      const response = await fetch(`/api/invoices/${initial.id}/arm`, { method: "POST" });
      const data = await response.json();
      if (stop) return;
      if (!response.ok || !data.ok) {
        setQrError(data.error || data.reason || "The wallet QR will appear once prices load.");
        return;
      }
      setSolQr({ url: data.transferUrl, amount: data.tokenAmount, symbol: data.symbol, price: data.priceLabel });
      setQrError(null);
    };
    arm();
    const timer = window.setInterval(arm, 60000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [initial.id]);

  const amount = formatFiat(invoice.amountFiat, invoice.currency);
  const shareText = `Please pay ${amount} for ${invoice.title}.\n${payUrl}\nYou'll see the amount before you pay.`;

  async function copy(value: string, kind: "link" | "key") {
    await navigator.clipboard.writeText(value);
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1600);
  }

  return (
    <div className="stack">
      {invoice.cluster !== "mainnet-beta" ? (
        <p className="banner">Practice network. Customers can pay with practice Solana. No real money moves.</p>
      ) : null}
      <div className="card stack">
        <div className="row-between">
          <p className="pill">{invoice.status === "paid" ? "Paid" : "Waiting"}</p>
          <span className="muted">{formatWhen(invoice.createdAt)}</span>
        </div>
        <h1 className="bill-title">{invoice.title}</h1>
        <p className="amount">{amount}</p>
        <p className="muted">{invoice.merchantName}</p>
        {invoice.status === "paid" ? (
          <div className="success-panel">
            <p>Payment confirmed. The receipt is ready.</p>
            <Link className="button" href={`/receipt/${invoice.id}`}>
              Open receipt
            </Link>
          </div>
        ) : (
          <p className="muted">This page updates on its own when the payment lands.</p>
        )}
      </div>

      <div className="card stack">
        <h2>Share the link</h2>
        <p className="muted">WhatsApp will show the shop, the amount, and a preview.</p>
        <div className="link-box">
          <code>{payUrl}</code>
          <button className="button-secondary" type="button" onClick={() => copy(payUrl, "link")}>
            {copied === "link" ? "Copied" : "Copy"}
          </button>
        </div>
        <div className="actions">
          <a className="button-secondary" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </a>
          <Link className="button-ghost" href={`/pay/${invoice.id}`}>
            Open payment page
          </Link>
        </div>
      </div>

      <div className="card stack">
        <h2>Wallet QR</h2>
        <p className="muted">
          Someone standing with you can scan this with Phantom or Solflare to pay in Solana. For another coin, send the link.
        </p>
        {solQr ? (
          <>
            <p>
              <strong>
                {solQr.amount} {solQr.symbol}
              </strong>
            </p>
            <p className="muted">{solQr.price}. The price refreshes about once a minute.</p>
            <QrCard value={solQr.url} caption={`Scan to pay ${invoice.merchantName} in Solana`} />
            <Attribution />
          </>
        ) : (
          <p className="muted">{qrError || "Getting today's Solana price…"}</p>
        )}
      </div>

      <details className="card details">
        <summary>Shop key</summary>
        <p className="muted">
          This opens your sales list in this browser. On another phone, paste it into Sales. Keep it private.
        </p>
        {shopKey ? (
          <div className="link-box">
            <code>{shopKey}</code>
            <button className="button-secondary" type="button" onClick={() => copy(shopKey, "key")}>
              {copied === "key" ? "Copied" : "Copy"}
            </button>
          </div>
        ) : (
          <p className="muted">The key is saved when you create a bill in this browser.</p>
        )}
        <p className="muted">Network: {networkLabel(invoice.cluster)}.</p>
      </details>
    </div>
  );
}
