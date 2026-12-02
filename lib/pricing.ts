import { CoinGeckoError, getCoinLogo, getOnchainTokenPayload, getSimplePrices } from "./coingecko";
import { resolveCoinInput } from "./coins";
import { settleToUsdc } from "./config";
import type { Currency } from "./format";
import { formatFiat } from "./format";
import { evaluateLiquidity, parseOnchainToken, safePoolStats } from "./liquidity";
import { isAllowlistedMint, WRAPPED_SOL } from "./mints";
import { PRICE_BUFFER_BPS, QuoteError, mulRound, divRound, quoteTokenRaw } from "./quotes";
import { mintExists } from "./solana";
import type { Invoice } from "./db";
import type { Quote, QuoteOk } from "./types";

function fiatKey(currency: Currency): "ngn" | "usd" | "ghs" | "kes" {
  return currency.toLowerCase() as "ngn" | "usd" | "ghs" | "kes";
}

function settlementNote(quote: Pick<QuoteOk, "kind" | "settlement">, devnet: boolean): string {
  if (devnet) {
    return "The shop receives this coin in their wallet. The receipt records what it was worth in naira. No real money moves on the practice network.";
  }
  if (quote.kind === "usdc") return "The shop receives USDC, a coin that stays near one US dollar.";
  if (quote.settlement === "usdc_swap") {
    return "When you pay, we try to switch this into USDC for the shop. If that switch isn't available, the shop receives this coin instead. The receipt still shows the naira value.";
  }
  return "The shop receives this coin. The receipt shows what it was worth in naira and dollars.";
}

export async function buildQuote(invoice: Invoice, mintInput: string): Promise<Quote> {
  const resolved = resolveCoinInput(mintInput, invoice.cluster);
  if (!resolved.ok) return { ok: false, reason: resolved.reason };

  let prices: Awaited<ReturnType<typeof getSimplePrices>>;
  try {
    prices = await getSimplePrices();
  } catch (error) {
    if (error instanceof CoinGeckoError) {
      return { ok: false, reason: "We couldn't load today's prices. Try again in a moment." };
    }
    throw error;
  }

  const currency = invoice.currency;
  const vs = fiatKey(currency);
  const usdcInBill = prices["usd-coin"][vs];
  const usdValue = currency === "USD" ? invoice.amountFiat : divRound(invoice.amountFiat, usdcInBill, 2);
  const ngnValue = currency === "NGN" ? invoice.amountFiat : mulRound(usdValue, prices["usd-coin"].ngn, 2);

  let symbol = "SOL";
  let name = "Solana";
  let decimals = 9;
  let logo: string | null = null;
  let priceFiat = prices.solana[vs];
  let gate: QuoteOk["gate"] = null;

  if (resolved.kind === "sol") {
    symbol = "SOL";
    name = "Solana";
    decimals = 9;
    priceFiat = prices.solana[vs];
    logo = await getCoinLogo("solana");
  } else if (resolved.kind === "usdc") {
    symbol = "USDC";
    name = "USDC";
    decimals = 6;
    priceFiat = prices["usd-coin"][vs];
    logo = await getCoinLogo("usd-coin");
  } else {
    let payload: unknown | null;
    try {
      payload = await getOnchainTokenPayload(resolved.mint);
    } catch (error) {
      if (error instanceof CoinGeckoError) {
        return { ok: false, reason: customerCoinError(error) };
      }
      throw error;
    }
    const parsed = payload ? parseOnchainToken(payload) : parseOnchainToken(null);
    if (!parsed.found || parsed.decimals == null || !parsed.priceUsd) {
      return {
        ok: false,
        reason: parsed.found
          ? "We couldn't find a price for this coin, so we can't tell you how much to pay."
          : "We couldn't find this coin on Solana. Check the address and try again.",
        name: parsed.name,
        symbol: parsed.symbol,
        logo: parsed.logo,
      };
    }
    const stats = safePoolStats(parsed.pools);
    const decision = evaluateLiquidity({
      found: true,
      allowlisted: isAllowlistedMint(resolved.mint),
      sellable: stats.sellable,
      liquidityUsd: stats.liquidityUsd,
      volume24hUsd: stats.volume24hUsd,
    });
    if (!decision.ok) {
      return {
        ok: false,
        reason: decision.reason,
        name: parsed.name,
        symbol: parsed.symbol,
        logo: parsed.logo,
        liquidityUsd: decision.liquidityUsd,
        volume24hUsd: decision.volume24hUsd,
      };
    }
    symbol = parsed.symbol || "Coin";
    name = parsed.name || symbol;
    decimals = parsed.decimals;
    logo = parsed.logo;
    priceFiat = currency === "USD" ? parsed.priceUsd : mulRound(parsed.priceUsd, usdcInBill, 12);
    gate = { liquidityUsd: decision.liquidityUsd, volume24hUsd: decision.volume24hUsd };
  }

  let quoted: { raw: bigint; amount: string };
  try {
    quoted = quoteTokenRaw({
      fiatAmount: invoice.amountFiat,
      pricePerTokenFiat: priceFiat,
      decimals,
    });
  } catch (error) {
    if (error instanceof QuoteError) return { ok: false, reason: error.message, name, symbol, logo };
    throw error;
  }

  const devnet = invoice.cluster !== "mainnet-beta";
  let payable = true;
  let payableNote: string | null = null;
  if (resolved.kind === "token") {
    const exists = await mintExists(invoice.cluster, resolved.mint);
    if (!exists) {
      payable = false;
      payableNote = devnet
        ? "People are trading this coin enough that a shop on the real network could accept it. This demo is on the practice network, which doesn't have this coin. Pay with Solana or USDC to finish."
        : "This coin isn't on this network, so it can't be sent.";
    }
  }

  const settlement = payable && resolved.kind !== "usdc" && settleToUsdc(invoice.cluster) ? "usdc_swap" : "direct";
  const quote: QuoteOk = {
    ok: true,
    kind: resolved.kind,
    mint: resolved.kind === "sol" ? null : resolved.mint,
    symbol,
    name,
    logo,
    decimals,
    tokenAmount: quoted.amount,
    tokenAmountRaw: quoted.raw.toString(),
    priceFiat,
    priceLabel: `1 ${symbol} = ${formatFiat(priceFiat, currency)}`,
    usdValue,
    ngnValue,
    bufferBps: PRICE_BUFFER_BPS,
    settlement,
    payable,
    payableNote,
    settlementNote: "",
    gate,
  };
  quote.settlementNote = settlementNote(quote, devnet);
  return quote;
}

function customerCoinError(error: CoinGeckoError): string {
  if (error.status === 401) {
    return "We can't look this coin up right now. You can still pay with Solana or USDC.";
  }
  if (error.status === 429) return "The price service is busy. Wait a few seconds and try again.";
  return "We couldn't check this coin just now. You can still pay with Solana or USDC.";
}

export function inputMintFor(quote: QuoteOk): string | null {
  if (quote.kind === "sol") return WRAPPED_SOL;
  return quote.mint;
}
