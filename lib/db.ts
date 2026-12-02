import fs from "fs";
import path from "path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";
import type { Currency } from "./format";
import { isCurrency } from "./format";
import type { Cluster } from "./mints";
import type { PublicInvoice, Settlement } from "./types";

export type CoinKind = "sol" | "usdc" | "token";

export type Invoice = {
  id: string;
  merchantKey: string;
  merchantName: string;
  merchantWallet: string;
  title: string;
  currency: Currency;
  amountFiat: string;
  reference: string;
  cluster: Cluster;
  status: "pending" | "paid";
  createdAt: string;
  lockMint: string | null;
  lockKind: CoinKind | null;
  lockSymbol: string | null;
  lockDecimals: number | null;
  lockTokenAmount: string | null;
  lockTokenRaw: string | null;
  lockPriceFiat: string | null;
  lockUsdValue: string | null;
  lockNgnValue: string | null;
  lockExpiresAt: string | null;
  lockSettlement: Settlement | null;
  lockLogo: string | null;
  lockMinOutRaw: string | null;
  solAmount: string | null;
  solRaw: string | null;
  solUsd: string | null;
  solNgn: string | null;
  solPrevAmount: string | null;
  solPrevUsd: string | null;
  solPrevNgn: string | null;
  pendingSignature: string | null;
  signature: string | null;
  payer: string | null;
  paidAt: string | null;
  paidMint: string | null;
  paidSymbol: string | null;
  paidAmount: string | null;
  paidUsdValue: string | null;
  paidNgnValue: string | null;
  paidSettlement: Settlement | null;
};

type GlobalDb = typeof globalThis & { __kobotillDb?: DatabaseSync };

function databasePath(): string {
  return process.env.DATABASE_PATH?.trim() || path.join(process.cwd(), "data", "kobotill.db");
}

function openDatabase(): DatabaseSync {
  const file = databasePath();
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      merchant_key TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      merchant_wallet TEXT NOT NULL,
      title TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount_fiat TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      cluster TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      lock_mint TEXT,
      lock_kind TEXT,
      lock_symbol TEXT,
      lock_decimals INTEGER,
      lock_token_amount TEXT,
      lock_token_raw TEXT,
      lock_price_fiat TEXT,
      lock_usd_value TEXT,
      lock_ngn_value TEXT,
      lock_expires_at TEXT,
      lock_settlement TEXT,
      lock_logo TEXT,
      lock_min_out_raw TEXT,
      sol_amount TEXT,
      sol_raw TEXT,
      sol_usd TEXT,
      sol_ngn TEXT,
      sol_prev_amount TEXT,
      sol_prev_usd TEXT,
      sol_prev_ngn TEXT,
      pending_signature TEXT,
      signature TEXT,
      payer TEXT,
      paid_at TEXT,
      paid_mint TEXT,
      paid_symbol TEXT,
      paid_amount TEXT,
      paid_usd_value TEXT,
      paid_ngn_value TEXT,
      paid_settlement TEXT
    );
    CREATE INDEX IF NOT EXISTS invoices_merchant ON invoices (merchant_key, created_at DESC);
  `);
  return db;
}

export function getDb(): DatabaseSync {
  const globalDb = globalThis as GlobalDb;
  if (!globalDb.__kobotillDb) globalDb.__kobotillDb = openDatabase();
  return globalDb.__kobotillDb;
}

function text(value: SQLOutputValue | undefined): string | null {
  if (value == null) return null;
  return String(value);
}

function integer(value: SQLOutputValue | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function asKind(value: string | null): CoinKind | null {
  return value === "sol" || value === "usdc" || value === "token" ? value : null;
}

function asSettlement(value: string | null): Settlement | null {
  return value === "direct" || value === "usdc_swap" ? value : null;
}

function mapInvoice(row: Record<string, SQLOutputValue>): Invoice {
  const currency = text(row.currency) ?? "NGN";
  return {
    id: text(row.id) ?? "",
    merchantKey: text(row.merchant_key) ?? "",
    merchantName: text(row.merchant_name) ?? "",
    merchantWallet: text(row.merchant_wallet) ?? "",
    title: text(row.title) ?? "",
    currency: isCurrency(currency) ? currency : "NGN",
    amountFiat: text(row.amount_fiat) ?? "0.00",
    reference: text(row.reference) ?? "",
    cluster: text(row.cluster) === "mainnet-beta" ? "mainnet-beta" : "devnet",
    status: text(row.status) === "paid" ? "paid" : "pending",
    createdAt: text(row.created_at) ?? "",
    lockMint: text(row.lock_mint),
    lockKind: asKind(text(row.lock_kind)),
    lockSymbol: text(row.lock_symbol),
    lockDecimals: integer(row.lock_decimals),
    lockTokenAmount: text(row.lock_token_amount),
    lockTokenRaw: text(row.lock_token_raw),
    lockPriceFiat: text(row.lock_price_fiat),
    lockUsdValue: text(row.lock_usd_value),
    lockNgnValue: text(row.lock_ngn_value),
    lockExpiresAt: text(row.lock_expires_at),
    lockSettlement: asSettlement(text(row.lock_settlement)),
    lockLogo: text(row.lock_logo),
    lockMinOutRaw: text(row.lock_min_out_raw),
    solAmount: text(row.sol_amount),
    solRaw: text(row.sol_raw),
    solUsd: text(row.sol_usd),
    solNgn: text(row.sol_ngn),
    solPrevAmount: text(row.sol_prev_amount),
    solPrevUsd: text(row.sol_prev_usd),
    solPrevNgn: text(row.sol_prev_ngn),
    pendingSignature: text(row.pending_signature),
    signature: text(row.signature),
    payer: text(row.payer),
    paidAt: text(row.paid_at),
    paidMint: text(row.paid_mint),
    paidSymbol: text(row.paid_symbol),
    paidAmount: text(row.paid_amount),
    paidUsdValue: text(row.paid_usd_value),
    paidNgnValue: text(row.paid_ngn_value),
    paidSettlement: asSettlement(text(row.paid_settlement)),
  };
}

export function toPublicInvoice(invoice: Invoice): PublicInvoice {
  return {
    id: invoice.id,
    merchantName: invoice.merchantName,
    title: invoice.title,
    currency: invoice.currency,
    amountFiat: invoice.amountFiat,
    wallet: invoice.merchantWallet,
    reference: invoice.reference,
    cluster: invoice.cluster,
    status: invoice.status,
    createdAt: invoice.createdAt,
    paidAt: invoice.paidAt,
    signature: invoice.signature,
    payer: invoice.payer,
    paidMint: invoice.paidMint,
    paidSymbol: invoice.paidSymbol,
    paidAmount: invoice.paidAmount,
    paidUsdValue: invoice.paidUsdValue,
    paidNgnValue: invoice.paidNgnValue,
    paidSettlement: invoice.paidSettlement,
  };
}

export function insertInvoice(input: {
  id: string;
  merchantKey: string;
  merchantName: string;
  merchantWallet: string;
  title: string;
  currency: Currency;
  amountFiat: string;
  reference: string;
  cluster: Cluster;
}): Invoice {
  getDb()
    .prepare(
      `INSERT INTO invoices (
        id, merchant_key, merchant_name, merchant_wallet, title, currency, amount_fiat,
        reference, cluster, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    )
    .run(
      input.id,
      input.merchantKey,
      input.merchantName,
      input.merchantWallet,
      input.title,
      input.currency,
      input.amountFiat,
      input.reference,
      input.cluster,
      new Date().toISOString(),
    );
  return getInvoice(input.id)!;
}

export function getInvoice(id: string): Invoice | null {
  const row = getDb().prepare("SELECT * FROM invoices WHERE id = ?").get(id);
  return row ? mapInvoice(row) : null;
}

export function listInvoices(merchantKey: string): Invoice[] {
  return getDb()
    .prepare("SELECT * FROM invoices WHERE merchant_key = ? ORDER BY created_at DESC")
    .all(merchantKey)
    .map(mapInvoice);
}

export function saveLock(
  id: string,
  lock: {
    mint: string | null;
    kind: CoinKind;
    symbol: string;
    decimals: number;
    tokenAmount: string;
    tokenRaw: string;
    priceFiat: string;
    usdValue: string;
    ngnValue: string;
    expiresAt: string;
    settlement: Settlement;
    logo: string | null;
  },
): void {
  getDb()
    .prepare(
      `UPDATE invoices SET
        lock_mint = ?, lock_kind = ?, lock_symbol = ?, lock_decimals = ?, lock_token_amount = ?,
        lock_token_raw = ?, lock_price_fiat = ?, lock_usd_value = ?, lock_ngn_value = ?,
        lock_expires_at = ?, lock_settlement = ?, lock_logo = ?, lock_min_out_raw = NULL
      WHERE id = ? AND status = 'pending'`,
    )
    .run(
      lock.mint,
      lock.kind,
      lock.symbol,
      lock.decimals,
      lock.tokenAmount,
      lock.tokenRaw,
      lock.priceFiat,
      lock.usdValue,
      lock.ngnValue,
      lock.expiresAt,
      lock.settlement,
      lock.logo,
      id,
    );
}

export function saveLockSettlement(id: string, settlement: Settlement, minOutRaw: string | null): void {
  getDb()
    .prepare("UPDATE invoices SET lock_settlement = ?, lock_min_out_raw = ? WHERE id = ? AND status = 'pending'")
    .run(settlement, minOutRaw, id);
}

export function saveSolQuote(
  id: string,
  quote: { amount: string; raw: string; usd: string; ngn: string },
): void {
  getDb()
    .prepare(
      `UPDATE invoices SET
        sol_prev_amount = CASE WHEN sol_amount IS NOT NULL AND sol_amount != ? THEN sol_amount ELSE sol_prev_amount END,
        sol_prev_usd = CASE WHEN sol_amount IS NOT NULL AND sol_amount != ? THEN sol_usd ELSE sol_prev_usd END,
        sol_prev_ngn = CASE WHEN sol_amount IS NOT NULL AND sol_amount != ? THEN sol_ngn ELSE sol_prev_ngn END,
        sol_amount = ?,
        sol_raw = ?,
        sol_usd = ?,
        sol_ngn = ?
      WHERE id = ? AND status = 'pending'`,
    )
    .run(quote.amount, quote.amount, quote.amount, quote.amount, quote.raw, quote.usd, quote.ngn, id);
}

export function savePendingSignature(id: string, signature: string): void {
  getDb()
    .prepare("UPDATE invoices SET pending_signature = ? WHERE id = ? AND status = 'pending'")
    .run(signature, id);
}

export function markPaid(
  id: string,
  payment: {
    signature: string;
    payer: string | null;
    mint: string | null;
    symbol: string;
    amount: string;
    usdValue: string | null;
    ngnValue: string | null;
    settlement: Settlement;
  },
): void {
  getDb()
    .prepare(
      `UPDATE invoices SET
        status = 'paid', signature = ?, payer = ?, paid_at = ?, paid_mint = ?, paid_symbol = ?,
        paid_amount = ?, paid_usd_value = ?, paid_ngn_value = ?, paid_settlement = ?
      WHERE id = ? AND status = 'pending'`,
    )
    .run(
      payment.signature,
      payment.payer,
      new Date().toISOString(),
      payment.mint,
      payment.symbol,
      payment.amount,
      payment.usdValue,
      payment.ngnValue,
      payment.settlement,
      id,
    );
}
