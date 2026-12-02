"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatFiat, formatWhen } from "@/lib/format";
import type { PublicInvoice } from "@/lib/types";

const KEY = "kobotill.shopKey";

type Totals = { currency: string; fiat: string; count: number };

export function SalesLog() {
  const [key, setKey] = useState("");
  const [invoices, setInvoices] = useState<PublicInvoice[] | null>(null);
  const [totals, setTotals] = useState<Totals[]>([]);
  const [ngn, setNgn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      setKey(saved);
      load(saved);
    }
  }, []);

  async function load(shopKey: string) {
    setError(null);
    const response = await fetch("/api/sales", { headers: { "x-shop-key": shopKey } });
    const data = await response.json();
    if (!response.ok) {
      setInvoices([]);
      setError(data.error || "Those bills couldn't be loaded.");
      return;
    }
    localStorage.setItem(KEY, shopKey);
    setInvoices(data.invoices);
    setTotals(data.totals);
    setNgn(data.ngnCollected);
  }

  return (
    <div className="stack">
      <div className="card stack">
        <h1 className="bill-title">Sales</h1>
        <p className="muted">Bills created with this shop key, newest first.</p>
        <form
          className="field"
          onSubmit={(event) => {
            event.preventDefault();
            load(key.trim());
          }}
        >
          <span>Shop key</span>
          <input className="key-input" value={key} onChange={(event) => setKey(event.target.value)} placeholder="shop_…" spellCheck={false} />
          <button className="button" type="submit">
            Show bills
          </button>
        </form>
        {error ? <p className="error">{error}</p> : null}
      </div>
      {invoices && invoices.length > 0 ? (
        <div className="card">
          <div className="totals">
            {totals.map((total) => (
              <div className="total" key={total.currency}>
                <strong>{formatFiat(total.fiat, total.currency)}</strong>
                <div className="muted">
                  {total.count} paid {total.count === 1 ? "bill" : "bills"}
                </div>
              </div>
            ))}
            {ngn ? (
              <div className="total">
                <strong>{formatFiat(ngn, "NGN")}</strong>
                <div className="muted">Paid bills, counted in naira</div>
              </div>
            ) : null}
          </div>
          <ul className="sales-list">
            {invoices.map((invoice) => (
              <li key={invoice.id}>
                <Link href={invoice.status === "paid" ? `/receipt/${invoice.id}` : `/bill/${invoice.id}`}>
                  <span>
                    <strong>{invoice.title}</strong>
                    <span className="muted">{formatWhen(invoice.createdAt)}</span>
                  </span>
                  <span>
                    <strong>{formatFiat(invoice.amountFiat, invoice.currency)}</strong>
                    <span className={invoice.status === "paid" ? "pill paid" : "pill"}>
                      {invoice.status === "paid" ? "Paid" : "Waiting"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {invoices && invoices.length === 0 && !error ? (
        <p className="muted">No bills yet. Create one from the home page.</p>
      ) : null}
    </div>
  );
}
