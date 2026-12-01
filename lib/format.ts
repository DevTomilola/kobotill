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
