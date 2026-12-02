export const PRICE_BUFFER_BPS = 50;
const SCALE = 18;

export class QuoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteError";
  }
}

export function decimalToScaled(value: string, scale: number): bigint {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new QuoteError("That amount is not a valid number.");
  }
  const [wholeRaw, fracRaw = ""] = trimmed.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "") || "0";
  let frac = fracRaw;
  let roundUp = false;
  if (frac.length > scale) {
    roundUp = frac[scale] >= "5";
    frac = frac.slice(0, scale);
  } else {
    frac = frac.padEnd(scale, "0");
  }
  let scaled = BigInt(whole) * 10n ** BigInt(scale) + BigInt(frac || "0");
  if (roundUp) scaled += 1n;
  return scaled;
}

export function formatRawAmount(raw: bigint, decimals: number, trim = true): string {
  if (decimals < 0) throw new QuoteError("This coin has unusual decimals, so we cannot price it safely.");
  const negative = raw < 0n;
  const value = negative ? -raw : raw;
  const text = value.toString().padStart(decimals + 1, "0");
  const whole = text.slice(0, text.length - decimals) || "0";
  let frac = decimals === 0 ? "" : text.slice(text.length - decimals);
  if (trim) frac = frac.replace(/0+$/, "");
  const body = frac ? `${whole}.${frac}` : whole;
  return negative ? `-${body}` : body;
}

export function numberToPlainDecimal(n: number): string {
  if (!Number.isFinite(n) || n <= 0) {
    throw new QuoteError("We could not find a price for this coin.");
  }
  const text = n.toLocaleString("en-US", {
    useGrouping: false,
    maximumSignificantDigits: 15,
  });
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new QuoteError("We could not read the price.");
  }
  return text;
}

export function asPositiveDecimal(value: unknown): string | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return numberToPlainDecimal(value);
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  if (!trimmed.split("").some((char) => char >= "1" && char <= "9")) return null;
  const [wholeRaw, fracRaw = ""] = trimmed.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "") || "0";
  const frac = fracRaw.replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

export function parseFiatAmount(input: string): string {
  const cleaned = input
    .trim()
    .replace(/[,\s]/g, "")
    .replace(/^(₦|\$|GH₵|GHS|KSh|KES|NGN|USD)/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new QuoteError("Enter the amount with up to two decimal places.");
  }
  const scaled = decimalToScaled(cleaned, 2);
  if (scaled <= 0n) throw new QuoteError("Enter an amount greater than zero.");
  if (scaled > 1_000_000_000_00n) throw new QuoteError("That amount is too large.");
  return formatRawAmount(scaled, 2, false);
}

export function quoteTokenRaw(options: {
  fiatAmount: string;
  pricePerTokenFiat: string;
  decimals: number;
  bufferBps?: number;
}): { raw: bigint; amount: string } {
  const bufferBps = options.bufferBps ?? PRICE_BUFFER_BPS;
  if (!Number.isInteger(options.decimals) || options.decimals < 0 || options.decimals > 12) {
    throw new QuoteError("This coin has unusual decimals, so we cannot price it safely.");
  }
  if (!Number.isInteger(bufferBps) || bufferBps < 0 || bufferBps > 1000) {
    throw new QuoteError("The price cushion is not valid.");
  }
  const fiat = decimalToScaled(options.fiatAmount, SCALE);
  const price = decimalToScaled(options.pricePerTokenFiat, SCALE);
  if (fiat <= 0n) throw new QuoteError("Enter an amount greater than zero.");
  if (price <= 0n) throw new QuoteError("We could not find a price for this coin.");

  const numer = fiat * BigInt(10_000 + bufferBps) * 10n ** BigInt(options.decimals);
  const denom = price * 10_000n;
  const raw = (numer + denom - 1n) / denom;
  if (raw <= 0n) throw new QuoteError("This bill is too small to pay with this coin.");
  return { raw, amount: formatRawAmount(raw, options.decimals) };
}

export function divRound(amount: string, rate: string, dp: number): string {
  const numerator = decimalToScaled(amount, SCALE) * 10n ** BigInt(dp);
  const denominator = decimalToScaled(rate, SCALE);
  if (denominator <= 0n) throw new QuoteError("We could not convert this amount.");
  const rounded = (numerator + denominator / 2n) / denominator;
  return formatRawAmount(rounded, dp, false);
}

export function mulRound(amount: string, rate: string, dp: number): string {
  const numerator = decimalToScaled(amount, SCALE) * decimalToScaled(rate, SCALE);
  const denominator = 10n ** BigInt(2 * SCALE - dp);
  const rounded = (numerator + denominator / 2n) / denominator;
  return formatRawAmount(rounded, dp, false);
}

export function sumScaled(values: string[], dp: number): string {
  let total = 0n;
  for (const value of values) {
    if (!value) continue;
    total += decimalToScaled(value, dp);
  }
  return formatRawAmount(total, dp, false);
}
