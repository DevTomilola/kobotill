"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CURRENCIES, type Currency, networkLabel } from "@/lib/format";

const KEY = "kobotill.shopKey";
const NAME = "kobotill.shopName";
const WALLET = "kobotill.wallet";

export function CreateBillForm({ cluster, onchain }: { cluster: string; onchain: boolean }) {
  const router = useRouter();
  const [merchantName, setMerchantName] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMerchantName(localStorage.getItem(NAME) ?? "");
    setWallet(localStorage.getItem(WALLET) ?? "");
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          merchantName,
          title,
          amount,
          currency,
          wallet,
          merchantKey: localStorage.getItem(KEY) ?? undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "The bill could not be created.");
        setBusy(false);
        return;
      }
      localStorage.setItem(KEY, data.merchantKey);
      localStorage.setItem(NAME, merchantName.trim());
      localStorage.setItem(WALLET, wallet.trim());
      router.push(data.billPath);
    } catch {
      setError("The bill could not be created. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>New bill</h2>
      <p className="muted">Your customer will see this on their phone before they pay.</p>
      {cluster !== "mainnet-beta" ? (
        <p className="banner">This server is on the {networkLabel(cluster).toLowerCase()}. No real money moves.</p>
      ) : null}
      <label className="field">
        <span>Your name or shop</span>
        <input value={merchantName} onChange={(event) => setMerchantName(event.target.value)} required maxLength={60} placeholder="Ada's Tailoring" />
      </label>
      <label className="field">
        <span>What is this payment for?</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={80} placeholder="Ankara dress" />
      </label>
      <label className="field">
        <span>Amount</span>
        <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required placeholder="15000" />
      </label>
      <div className="field">
        <span>Currency</span>
        <div className="segmented" role="radiogroup" aria-label="Currency">
          {CURRENCIES.map((code) => (
            <button key={code} type="button" role="radio" aria-checked={currency === code} onClick={() => setCurrency(code)}>
              {code}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Wallet that should receive the money</span>
        <input
          className="wallet-input"
          value={wallet}
          onChange={(event) => setWallet(event.target.value)}
          required
          spellCheck={false}
          autoCapitalize="off"
          placeholder="Paste the address from Phantom or Solflare"
        />
        <p className="help">This is the long address in your wallet app. On the practice network, a test wallet is fine.</p>
      </label>
      {!onchain ? (
        <p className="help">Solana and USDC work now. Checking other coins needs a CoinGecko key in the server setup.</p>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={busy}>
        {busy ? "Creating the link…" : "Create payment link"}
      </button>
    </form>
  );
}
