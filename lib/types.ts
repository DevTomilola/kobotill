import type { Currency } from "./format";
import type { Cluster } from "./mints";

export type Settlement = "direct" | "usdc_swap";
export type CoinKind = "sol" | "usdc" | "token";

export type QuoteOk = {
  ok: true;
  kind: CoinKind;
  mint: string | null;
  symbol: string;
  name: string;
  logo: string | null;
  decimals: number;
  tokenAmount: string;
  tokenAmountRaw: string;
  priceFiat: string;
  priceLabel: string;
  usdValue: string;
  ngnValue: string;
  bufferBps: number;
  settlement: Settlement;
  payable: boolean;
  payableNote: string | null;
  settlementNote: string;
  gate: { liquidityUsd: number | null; volume24hUsd: number | null } | null;
};

export type QuoteNo = {
  ok: false;
  reason: string;
  name?: string | null;
  symbol?: string | null;
  logo?: string | null;
  liquidityUsd?: number | null;
  volume24hUsd?: number | null;
};

export type Quote = QuoteOk | QuoteNo;

export type ArmedQuote = QuoteOk & {
  transferUrl: string;
  transactionRequestUrl: string;
  qrUrl: string;
  qrKind: "transfer" | "transaction";
  expiresAt: string;
};

export type PublicInvoice = {
  id: string;
  merchantName: string;
  title: string;
  currency: Currency;
  amountFiat: string;
  wallet: string;
  reference: string;
  cluster: Cluster;
  status: "pending" | "paid";
  createdAt: string;
  paidAt: string | null;
  signature: string | null;
  payer: string | null;
  paidMint: string | null;
  paidSymbol: string | null;
  paidAmount: string | null;
  paidUsdValue: string | null;
  paidNgnValue: string | null;
  paidSettlement: Settlement | null;
};

export type Expectation = {
  kind: "sol" | "spl";
  amount: string;
  mint: string | null;
  symbol: string;
  decimals: number;
  settlement: Settlement;
  usdValue: string | null;
  ngnValue: string | null;
  minOutRaw: string | null;
};
