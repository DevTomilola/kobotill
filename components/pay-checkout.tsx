"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Transaction, VersionedTransaction } from "@solana/web3.js";
import { Attribution } from "./attribution";
import { QrCard } from "./qr-card";
import { WalletProviders } from "./wallet-providers";
import { formatFiat, shortenAddress } from "@/lib/format";
import type { ArmedQuote, PublicInvoice, QuoteNo, QuoteOk } from "@/lib/types";

type Choice = "sol" | "usdc" | "other";

export function PayCheckout({
  invoice,
  endpoint,
}: {
  invoice: PublicInvoice;
  endpoint: string;
}) {
  return (
    <WalletProviders endpoint={endpoint} cluster={invoice.cluster}>
      <Checkout initial={invoice} />
    </WalletProviders>
  );
}

function Checkout({ initial }: { initial: PublicInvoice }) {
  const { connection } = useConnection();
  const { publicKey, signTransaction, disconnect, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [invoice, setInvoice] = useState(initial);
  const [choice, setChoice] = useState<Choice>("sol");
  const [otherMint, setOtherMint] = useState("");
  const [activeMint, setActiveMint] = useState("sol");
  const [quote, setQuote] = useState<ArmedQuote | QuoteOk | null>(null);
  const [refusal, setRefusal] = useState<QuoteNo | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<"idle" | "signing" | "submitting" | "confirming">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [airdropMsg, setAirdropMsg] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const tick = async () => {
      const response = await fetch(`/api/invoices/${initial.id}/status`);
      if (response.ok) {
        const data = await response.json();
        if (!stop && data.invoice) setInvoice(data.invoice);
        if (data.invoice?.status === "paid") return;
      }
      if (!stop) timer = window.setTimeout(tick, document.hidden ? 15000 : 4000);
    };
    timer = window.setTimeout(tick, 3000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [initial.id]);

  useEffect(() => {
    if (choice === "other") return;
    let stop = false;
    const load = async () => {
      if (phase !== "idle") return;
      await refresh(choice, true);
    };
    load();
    const timer = window.setInterval(() => {
      if (!stop && phase === "idle") refresh(choice, true);
    }, 45000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
    // refresh identity is stable enough for this screen; phase gates the interval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice, initial.id]);

  useEffect(() => {
    if (!publicKey) return;
    let stop = false;
    connection
      .getBalance(publicKey)
      .then((value) => {
        if (!stop) setBalance(value);
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [publicKey, connection, airdropMsg]);

  async function refresh(mint: string, arm: boolean) {
    setLoading(true);
    setActiveMint(mint);
    try {
      const response = await fetch(
        arm ? `/api/invoices/${initial.id}/lock` : `/api/invoices/${initial.id}/quote?mint=${encodeURIComponent(mint)}`,
        arm
          ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint }) }
          : undefined,
      );
      const data = await response.json();
      if (!response.ok) {
        setQuote(null);
        setRefusal(null);
        setQuoteError(data.error || "We couldn't price this just now.");
      } else if (!data.ok) {
        setQuote(null);
        setRefusal(data);
        setQuoteError(null);
      } else {
        setQuote(data);
        setRefusal(null);
        setQuoteError(null);
      }
    } catch {
      setQuoteError("We couldn't price this just now.");
    } finally {
      setLoading(false);
    }
  }

  async function checkOther() {
    const mint = otherMint.trim();
    if (!mint) return;
    setLoading(true);
    setActiveMint(mint);
    try {
      const response = await fetch(`/api/invoices/${initial.id}/quote?mint=${encodeURIComponent(mint)}`);
      const data = await response.json();
      if (!response.ok) {
        setQuote(null);
        setRefusal(null);
        setQuoteError(data.error || "We couldn't check this coin.");
        return;
      }
      if (!data.ok) {
        setQuote(null);
        setRefusal(data);
        setQuoteError(null);
        return;
      }
      if (data.payable) {
        await refresh(mint, true);
        return;
      }
      setQuote(data);
      setRefusal(null);
      setQuoteError(null);
    } catch {
      setQuoteError("We couldn't check this coin.");
    } finally {
      setLoading(false);
    }
  }

  async function pay() {
    if (!publicKey || !signTransaction) {
      setVisible(true);
      return;
    }
    setActionError(null);
    setNote(null);
    setPhase("signing");
    try {
      const lockedResponse = await fetch(`/api/invoices/${initial.id}/lock`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mint: activeMint }),
      });
      const locked = await lockedResponse.json();
      if (!lockedResponse.ok || !locked.ok) {
        throw new Error(locked.error || locked.reason || "The price could not be refreshed.");
      }
      if (!locked.payable) throw new Error(locked.payableNote || "This coin can't be used for this bill.");
      if (quote?.ok && locked.tokenAmountRaw !== quote.tokenAmountRaw) {
        setQuote(locked);
        setNote("The price moved. Check the new amount, then tap pay again.");
        setPhase("idle");
        return;
      }
      setQuote(locked);
      const builtResponse = await fetch(`/api/solana-pay/${initial.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: publicKey.toBase58(), mint: activeMint }),
      });
      const built = await builtResponse.json();
      if (!builtResponse.ok) throw new Error(built.error || "The payment could not be prepared.");
      if (built.message && locked.settlement === "direct" && locked.kind !== "usdc") setNote(null);
      const signed = await signAndSerialize(built.transaction, signTransaction);
      setPhase("submitting");
      const submitResponse = await fetch(`/api/invoices/${initial.id}/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transaction: signed }),
      });
      const submitted = await submitResponse.json();
      if (!submitResponse.ok) throw new Error(submitted.error || "The payment could not be sent.");
      setPhase("confirming");
      for (let attempt = 0; attempt < 20; attempt += 1) {
        await wait(2000);
        const status = await fetch(`/api/invoices/${initial.id}/status`);
        const body = await status.json();
        if (body.invoice?.status === "paid") {
          setInvoice(body.invoice);
          setPhase("idle");
          return;
        }
      }
      setNote("The payment was sent. Confirmation can take a moment — this page will update.");
      setPhase("idle");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The payment was not sent.";
      setActionError(/reject|cancel|denied|closed/i.test(message) ? "You closed the wallet before approving. Nothing was sent." : message);
      setPhase("idle");
    }
  }

  async function airdrop() {
    if (!publicKey) return;
    setAirdropMsg("Adding practice Solana…");
    const response = await fetch("/api/devnet/airdrop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: publicKey.toBase58() }),
    });
    const data = await response.json();
    if (!response.ok) {
      setAirdropMsg(data.error || "Practice Solana couldn't be added.");
      return;
    }
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await wait(1500);
      try {
        const value = await connection.getBalance(publicKey);
        if (value > 0) {
          setBalance(value);
          setAirdropMsg("Practice Solana is in the wallet.");
          return;
        }
      } catch {
        break;
      }
    }
    setAirdropMsg("The request was accepted. Check the wallet again in a moment, or use the public faucet.");
  }

  if (invoice.status === "paid") {
    return (
      <section className="card stack">
        <div className="success-panel">
          <p className="stamp">PAID</p>
          <h2>This bill is paid.</h2>
          <p>
            {invoice.merchantName} has the receipt
            {invoice.paidAmount && invoice.paidSymbol ? ` for ${invoice.paidAmount} ${invoice.paidSymbol}` : ""}.
          </p>
        </div>
        <Link className="button" href={`/receipt/${invoice.id}`}>
          Open the receipt
        </Link>
      </section>
    );
  }

  const amount = formatFiat(invoice.amountFiat, invoice.currency);
  const busy = phase !== "idle";

  return (
    <div className="stack">
      {invoice.cluster !== "mainnet-beta" ? (
        <p className="banner">
          Practice network. No real money moves. Prices are live market prices, so the bill still matches everyday money.
          If your wallet says the network is wrong, turn on test networks in its settings and choose Devnet.
        </p>
      ) : null}
      <p className="shop-kicker">{invoice.merchantName}</p>
      <h1 className="bill-title">{invoice.title}</h1>
      <p className="amount">{amount}</p>
      <p className="muted">Choose a coin. You'll see exactly what leaves your wallet before you approve it.</p>

      <div className="token-list" role="radiogroup" aria-label="How to pay">
        <TokenButton
          checked={choice === "sol"}
          title="Solana"
          detail="Solana's own coin"
          onClick={() => setChoice("sol")}
        />
        <TokenButton
          checked={choice === "usdc"}
          title="USDC"
          detail="A coin that stays near one US dollar"
          onClick={() => setChoice("usdc")}
        />
        <TokenButton
          checked={choice === "other"}
          title="Another Solana coin"
          detail="We check that a shop could actually sell it"
          onClick={() => {
            setChoice("other");
            setQuote(null);
            setRefusal(null);
          }}
        />
      </div>

      {choice === "other" ? (
        <div className="field">
          <span>Coin address</span>
          <input
            className="wallet-input"
            value={otherMint}
            onChange={(event) => setOtherMint(event.target.value)}
            placeholder="Paste the coin address"
            spellCheck={false}
            autoCapitalize="off"
          />
          <button className="button" type="button" onClick={checkOther} disabled={loading || !otherMint.trim()}>
            {loading ? "Checking the coin…" : "Check this coin"}
          </button>
        </div>
      ) : null}

      {loading && choice !== "other" ? <p className="muted">Getting today's price…</p> : null}
      {quoteError ? <p className="error">{quoteError}</p> : null}
      {refusal ? (
        <div className="refusal">
          <h3>We can't take {refusal.symbol || "this coin"}</h3>
          <p>{refusal.reason}</p>
          <Attribution onchain />
        </div>
      ) : null}
      {quote?.ok ? (
        <div className="quote" aria-live="polite">
          <p className="muted">You send</p>
          <strong>
            {quote.tokenAmount} {quote.symbol}
          </strong>
          <p>{quote.priceLabel}</p>
          <p className="muted">Includes a 0.5% cushion so a small price move still covers the bill.</p>
          <p className="muted">{quote.settlementNote}</p>
          {quote.payableNote ? <p className="note">{quote.payableNote}</p> : null}
          <Attribution onchain={quote.kind === "token"} />
          {"qrUrl" in quote && quote.qrUrl ? (
            <QrCard
              value={quote.qrUrl}
              caption={
                quote.qrKind === "transaction"
                  ? "Or scan this with your wallet. We prepare the payment, including the switch into USDC when we can."
                  : "Or scan this with Phantom or Solflare."
              }
            />
          ) : null}
        </div>
      ) : null}

      {connected && publicKey ? (
        <p className="muted row-between">
          <span>Connected {shortenAddress(publicKey.toBase58())}</span>
          <button className="button-ghost" type="button" onClick={() => disconnect().catch(() => undefined)}>
            Disconnect
          </button>
        </p>
      ) : null}
      {invoice.cluster !== "mainnet-beta" && publicKey && (balance == null || balance < 20_000_000) ? (
        <div className="note">
          <p>This wallet needs practice Solana before it can pay. The public faucet can add it. Paste your wallet address there, then come back.</p>
          <a className="button" href="https://faucet.solana.com" target="_blank" rel="noopener noreferrer">
            Open the practice faucet
          </a>
          <button className="button-ghost" type="button" onClick={airdrop}>
            Try adding it from this app
          </button>
          {airdropMsg ? <p>{airdropMsg}</p> : null}
        </div>
      ) : null}
      {note ? <p className="note">{note}</p> : null}
      {actionError ? <p className="error">{actionError}</p> : null}
      <button
        className="button"
        type="button"
        onClick={pay}
        disabled={busy || !quote?.ok || !quote.payable || loading}
      >
        {busy
          ? phase === "confirming"
            ? "Waiting for confirmation…"
            : "Check your wallet…"
          : connected && quote?.ok
            ? `Pay ${quote.tokenAmount} ${quote.symbol}`
            : "Connect wallet"}
      </button>
      <details className="details">
        <summary>What is happening?</summary>
        <p className="muted">
          The shop priced this bill in {networkWords(invoice.currency)}. We turn that into an amount of the coin you
          pick, using today's market price. Your wallet sends that amount. The shop gets a receipt they can read in
          everyday money.
        </p>
      </details>
    </div>
  );
}

function TokenButton({
  checked,
  title,
  detail,
  onClick,
}: {
  checked: boolean;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button className="token" type="button" role="radio" aria-checked={checked} onClick={onClick}>
      <span className="coin" aria-hidden="true">
        {title.slice(0, 1)}
      </span>
      <span>
        {title}
        <small>{detail}</small>
      </span>
    </button>
  );
}

function networkWords(currency: string): string {
  if (currency === "NGN") return "naira";
  if (currency === "GHS") return "cedis";
  if (currency === "KES") return "shillings";
  return "dollars";
}

async function signAndSerialize(
  base64: string,
  signTransaction: <T extends Transaction | VersionedTransaction>(transaction: T) => Promise<T>,
): Promise<string> {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  try {
    const legacy = Transaction.from(bytes);
    const signed = await signTransaction(legacy);
    return bytesToBase64(signed.serialize({ requireAllSignatures: false, verifySignatures: false }));
  } catch {
    const versioned = VersionedTransaction.deserialize(bytes);
    const signed = await signTransaction(versioned);
    return bytesToBase64(signed.serialize());
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const size = 0x8000;
  for (let index = 0; index < bytes.length; index += size) {
    binary += String.fromCharCode(...bytes.subarray(index, index + size));
  }
  return btoa(binary);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
