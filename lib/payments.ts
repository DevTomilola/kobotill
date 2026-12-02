import BigNumber from "bignumber.js";
import { validateTransfer } from "@solana/pay";
import { PublicKey } from "@solana/web3.js";
import { decimalToScaled, formatRawAmount } from "./quotes";
import { paymentExpectations } from "./expectations";
import { USDC_MAINNET, usdcMint } from "./mints";
import { buildQuote, inputMintFor } from "./pricing";
import { tryBuildUsdcSwap } from "./jupiter";
import {
  getInvoice,
  markPaid,
  saveLock,
  saveLockSettlement,
  savePendingSignature,
  saveSolQuote,
  type Invoice,
} from "./db";
import {
  buildDirectTransfer,
  feePayerOf,
  getConnection,
  paymentMemo,
  plainSendError,
  serializeTransaction,
  transactionIncludesReference,
  transactionRequestUrl,
  transferRequestUrl,
} from "./solana";
import type { ArmedQuote, Quote, QuoteOk } from "./types";

const LOCK_MS = 10 * 60 * 1000;

function urlsFor(invoice: Invoice, quote: QuoteOk, origin: string): Omit<ArmedQuote, keyof QuoteOk> {
  const recipient = new PublicKey(invoice.merchantWallet);
  const reference = new PublicKey(invoice.reference);
  const splToken = quote.mint ? new PublicKey(quote.mint) : undefined;
  const transferUrl = transferRequestUrl({
    recipient,
    amount: quote.tokenAmount,
    splToken,
    reference,
    label: invoice.merchantName,
    message: invoice.title,
    memo: paymentMemo(invoice.id),
  });
  const endpoint = new URL(`${origin}/api/solana-pay/${invoice.id}`);
  endpoint.searchParams.set("mint", quote.kind === "token" ? quote.mint || "sol" : quote.kind);
  const requestUrl = transactionRequestUrl(endpoint, invoice.merchantName);
  const useTransaction = quote.settlement === "usdc_swap";
  return {
    transferUrl,
    transactionRequestUrl: requestUrl,
    qrUrl: useTransaction ? requestUrl : transferUrl,
    qrKind: useTransaction ? "transaction" : "transfer",
    expiresAt: new Date(Date.now() + LOCK_MS).toISOString(),
  };
}

export async function quoteInvoice(invoice: Invoice, mintInput: string): Promise<Quote> {
  return buildQuote(invoice, mintInput);
}

export async function lockInvoice(invoice: Invoice, mintInput: string, origin: string): Promise<Quote | ArmedQuote> {
  if (invoice.status === "paid") {
    return { ok: false, reason: "This bill is already paid." };
  }
  const quote = await buildQuote(invoice, mintInput);
  if (!quote.ok || !quote.payable) return quote;
  const extra = urlsFor(invoice, quote, origin);
  saveLock(invoice.id, {
    mint: quote.mint,
    kind: quote.kind,
    symbol: quote.symbol,
    decimals: quote.decimals,
    tokenAmount: quote.tokenAmount,
    tokenRaw: quote.tokenAmountRaw,
    priceFiat: quote.priceFiat,
    usdValue: quote.usdValue,
    ngnValue: quote.ngnValue,
    expiresAt: extra.expiresAt,
    settlement: quote.settlement,
    logo: quote.logo,
  });
  return { ...quote, ...extra };
}

export async function armSolInvoice(invoice: Invoice): Promise<ArmedQuote | Quote> {
  const quote = await buildQuote(invoice, "sol");
  if (!quote.ok || !quote.payable) return quote;
  saveSolQuote(invoice.id, {
    amount: quote.tokenAmount,
    raw: quote.tokenAmountRaw,
    usd: quote.usdValue,
    ngn: quote.ngnValue,
  });
  const recipient = new PublicKey(invoice.merchantWallet);
  const reference = new PublicKey(invoice.reference);
  const transferUrl = transferRequestUrl({
    recipient,
    amount: quote.tokenAmount,
    reference,
    label: invoice.merchantName,
    message: invoice.title,
    memo: paymentMemo(invoice.id),
  });
  return {
    ...quote,
    transferUrl,
    transactionRequestUrl: "",
    qrUrl: transferUrl,
    qrKind: "transfer",
    expiresAt: new Date(Date.now() + LOCK_MS).toISOString(),
  };
}

export async function buildSolanaPayTransaction(invoice: Invoice, account: string, mintInput: string) {
  if (invoice.status === "paid") {
    throw new Error("This bill is already paid.");
  }
  let payer: PublicKey;
  try {
    payer = new PublicKey(account);
  } catch {
    throw new Error("That wallet address doesn't look right.");
  }
  const quote = await buildQuote(invoice, mintInput);
  if (!quote.ok) throw new Error(quote.reason);
  if (!quote.payable) throw new Error(quote.payableNote || "This coin can't be used for this bill.");
  const expiresAt = new Date(Date.now() + LOCK_MS).toISOString();
  saveLock(invoice.id, {
    mint: quote.mint,
    kind: quote.kind,
    symbol: quote.symbol,
    decimals: quote.decimals,
    tokenAmount: quote.tokenAmount,
    tokenRaw: quote.tokenAmountRaw,
    priceFiat: quote.priceFiat,
    usdValue: quote.usdValue,
    ngnValue: quote.ngnValue,
    expiresAt,
    settlement: quote.settlement,
    logo: quote.logo,
  });

  const recipient = new PublicKey(invoice.merchantWallet);
  const reference = new PublicKey(invoice.reference);
  const memo = paymentMemo(invoice.id);
  let note: string | null = null;
  let transaction;
  try {
    transaction = await buildDirectTransfer({
      cluster: invoice.cluster,
      payer,
      recipient,
      amount: quote.tokenAmount,
      splToken: quote.mint ? new PublicKey(quote.mint) : undefined,
      reference,
      memo,
    });
  } catch (error) {
    console.error("transfer build failed", error instanceof Error ? error.message : error);
    if (error instanceof Error && /wallet|coin|faucet|network fee|isn't on this network|too small/i.test(error.message)) {
      throw error;
    }
    throw new Error("The payment could not be prepared. Check the wallet and try again.");
  }
  let settlement = "direct" as const;

  if (quote.settlement === "usdc_swap") {
    const inputMint = inputMintFor(quote);
    if (inputMint) {
      const swap = await tryBuildUsdcSwap({
        payer,
        merchant: recipient,
        inputMint,
        amountRaw: quote.tokenAmountRaw,
        billUsd: quote.usdValue,
        reference,
      });
      if ("tx" in swap) {
        saveLockSettlement(invoice.id, "usdc_swap", swap.minOutRaw);
        return {
          transaction: serializeTransaction(swap.tx),
          message: `Pay ${invoice.title}`,
          settlement: "usdc_swap" as const,
          note: "This payment switches the coin into USDC for the shop.",
          quote,
        };
      }
      note = swap.fallback;
      saveLockSettlement(invoice.id, "direct", null);
    }
  }

  return {
    transaction: serializeTransaction(transaction),
    message: `Pay ${invoice.title}`,
    settlement,
    note,
    quote,
  };
}

export async function submitSignedTransaction(invoice: Invoice, base64: string): Promise<string> {
  if (invoice.status === "paid") throw new Error("This bill is already paid.");
  let bytes: Buffer;
  try {
    bytes = Buffer.from(base64, "base64");
  } catch {
    throw new Error("That payment could not be read.");
  }
  if (!transactionIncludesReference(bytes, invoice.reference)) {
    throw new Error("That payment doesn't belong to this bill.");
  }
  try {
    const signature = await getConnection(invoice.cluster).sendRawTransaction(bytes, {
      skipPreflight: false,
      maxRetries: 3,
    });
    savePendingSignature(invoice.id, signature);
    return signature;
  } catch (error) {
    console.error("send failed", error instanceof Error ? error.message : error);
    throw new Error(plainSendError(error));
  }
}

export async function confirmInvoice(invoice: Invoice): Promise<Invoice> {
  if (invoice.status === "paid") return invoice;
  const connection = getConnection(invoice.cluster);
  let signatures;
  try {
    signatures = await connection.getSignaturesForAddress(new PublicKey(invoice.reference), { limit: 15 });
  } catch (error) {
    console.error("reference lookup failed", error instanceof Error ? error.message : error);
    return invoice;
  }
  const fresh = getInvoice(invoice.id) ?? invoice;
  const expectations = paymentExpectations(fresh);
  const recipient = new PublicKey(fresh.merchantWallet);
  const reference = new PublicKey(fresh.reference);
  const memo = paymentMemo(fresh.id);

  for (const info of signatures) {
    if (info.err) continue;
    for (const expected of expectations) {
      if (expected.settlement === "usdc_swap" && expected.minOutRaw) {
        const received = await usdcDelta(fresh, info.signature);
        if (received != null && received >= BigInt(expected.minOutRaw)) {
          const current = getInvoice(fresh.id);
          if (current?.status === "paid") return current;
          markPaid(fresh.id, {
            signature: info.signature,
            payer: await readPayer(fresh, info.signature),
            mint: USDC_MAINNET,
            symbol: "USDC",
            amount: formatRawAmount(received, 6),
            usdValue: expected.usdValue,
            ngnValue: expected.ngnValue,
            settlement: "usdc_swap",
          });
          return getInvoice(fresh.id) ?? fresh;
        }
      }
      const matched = await matchesTransfer(connection, info.signature, recipient, reference, memo, expected.amount, expected.mint);
      const received =
        !matched && expected.kind === "spl" && expected.mint
          ? await tokenDelta(fresh, info.signature, expected.mint)
          : null;
      const needed = expected.kind === "spl" ? decimalToScaled(expected.amount, expected.decimals) : 0n;
      if (!matched && (received == null || received < needed)) continue;
      const current = getInvoice(fresh.id);
      if (current?.status === "paid") return current;
      markPaid(fresh.id, {
        signature: info.signature,
        payer: await readPayer(fresh, info.signature),
        mint: expected.mint,
        symbol: expected.symbol,
        amount: expected.amount,
        usdValue: expected.usdValue,
        ngnValue: expected.ngnValue,
        settlement: "direct",
      });
      return getInvoice(fresh.id) ?? fresh;
    }
  }
  return getInvoice(fresh.id) ?? fresh;
}

async function matchesTransfer(
  connection: ReturnType<typeof getConnection>,
  signature: string,
  recipient: PublicKey,
  reference: PublicKey,
  memo: string,
  amount: string,
  mint: string | null,
): Promise<boolean> {
  const fields = {
    recipient,
    amount: new BigNumber(amount),
    splToken: mint ? new PublicKey(mint) : undefined,
    reference,
  };
  try {
    await validateTransfer(connection, signature, { ...fields, memo }, { commitment: "confirmed" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/memo/i.test(message)) return false;
  }
  try {
    await validateTransfer(connection, signature, fields, { commitment: "confirmed" });
    return true;
  } catch {
    return false;
  }
}

async function usdcDelta(invoice: Invoice, signature: string): Promise<bigint | null> {
  return tokenDelta(invoice, signature, usdcMint(invoice.cluster));
}

async function tokenDelta(invoice: Invoice, signature: string, mint: string): Promise<bigint | null> {
  const tx = await getConnection(invoice.cluster).getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx?.meta || tx.meta.err) return null;
  const pre = tx.meta.preTokenBalances?.find((balance) => balance.mint === mint && balance.owner === invoice.merchantWallet);
  const post = tx.meta.postTokenBalances?.find((balance) => balance.mint === mint && balance.owner === invoice.merchantWallet);
  if (!post?.uiTokenAmount?.amount) return null;
  return BigInt(post.uiTokenAmount.amount) - BigInt(pre?.uiTokenAmount?.amount ?? "0");
}

async function readPayer(invoice: Invoice, signature: string): Promise<string | null> {
  try {
    const tx = await getConnection(invoice.cluster).getTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    return feePayerOf(tx);
  } catch {
    return null;
  }
}
