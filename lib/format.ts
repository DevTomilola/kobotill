export const CURRENCIES = ["NGN", "GHS", "KES", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

const LOCALES: Record<Currency, string> = {
  NGN: "en-NG",
  GHS: "en-GH",
  KES: "en-KE",
  USD: "en-US",
};

export function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

export function formatFiat(amount: string | number, currency: string): string {
  const value = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(value) || !isCurrency(currency)) return "—";
  return new Intl.NumberFormat(LOCALES[currency], {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function oneUnitOf(currency: Currency): string {
  return formatFiat(1, currency).replace(/\.00$/, "");
}

export function formatUnitRate(pricePerToken: string | number, currency: string, symbol: string): string {
  if (!isCurrency(currency) || !symbol.trim()) return "—";
  const price = typeof pricePerToken === "number" ? pricePerToken : Number(pricePerToken);
  if (!Number.isFinite(price) || price <= 0) return "—";
  if (price >= 0.01) return `1 ${symbol} = ${formatFiat(price, currency)}`;
  const tokensPerFiat = 1 / price;
  if (!Number.isFinite(tokensPerFiat)) return "—";
  const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(tokensPerFiat));
  return `${oneUnitOf(currency)} = ${count} ${symbol}`;
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(date);
}

export function shortenAddress(value: string, lead = 4, tail = 4): string {
  if (value.length <= lead + tail + 1) return value;
  return `${value.slice(0, lead)}…${value.slice(-tail)}`;
}

export function networkLabel(cluster: string): string {
  return cluster === "mainnet-beta" ? "Solana" : "Practice network";
}

export function explorerTxUrl(signature: string, cluster: string): string {
  const base = `https://explorer.solana.com/tx/${signature}`;
  return cluster === "mainnet-beta" ? base : `${base}?cluster=${cluster}`;
}

export function currencyName(currency: Currency): string {
  switch (currency) {
    case "NGN":
      return "naira";
    case "GHS":
      return "cedis";
    case "KES":
      return "shillings";
    case "USD":
      return "dollars";
  }
}
