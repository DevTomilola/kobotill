import { USDC_MAINNET, USDT_MAINNET, WRAPPED_SOL } from "./mints";

export const MIN_POOL_LIQUIDITY_USD = 10_000;
export const MIN_VOLUME_24H_USD = 2_000;

const RELIABLE_QUOTES = new Set([
  `solana_${WRAPPED_SOL}`,
  `solana_${USDC_MAINNET}`,
  `solana_${USDT_MAINNET}`,
]);

export type PoolSnap = {
  address: string | null;
  name: string | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  quoteTokenId: string | null;
};

export type ParsedToken = {
  found: boolean;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  logo: string | null;
  coinId: string | null;
  priceUsd: string | null;
  pools: PoolSnap[];
};

export type GateResult =
  | { ok: true; liquidityUsd: number | null; volume24hUsd: number | null }
  | { ok: false; reason: string; liquidityUsd: number | null; volume24hUsd: number | null };

export function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(1)} billion`;
  if (abs >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)} million`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function toUsd(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function volume24h(value: unknown): number | null {
  if (value && typeof value === "object" && "h24" in value) {
    return toUsd((value as { h24?: unknown }).h24);
  }
  return toUsd(value);
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function positiveDecimal(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 15 });
  }
  if (typeof value !== "string" || !/^\d+(\.\d+)?$/.test(value.trim())) return null;
  if (Number(value) <= 0) return null;
  return value.trim();
}

export function parseOnchainToken(payload: unknown): ParsedToken {
  const empty: ParsedToken = {
    found: false,
    name: null,
    symbol: null,
    decimals: null,
    logo: null,
    coinId: null,
    priceUsd: null,
    pools: [],
  };
  if (!payload || typeof payload !== "object") return empty;
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== "object") return empty;
  const attributes = (data as { attributes?: unknown }).attributes;
  if (!attributes || typeof attributes !== "object") return empty;
  const attr = attributes as Record<string, unknown>;
  const included = Array.isArray((payload as { included?: unknown }).included)
    ? ((payload as { included: unknown[] }).included)
    : [];

  const pools: PoolSnap[] = [];
  for (const item of included) {
    if (!item || typeof item !== "object") continue;
    const row = item as {
      type?: unknown;
      attributes?: Record<string, unknown>;
      relationships?: { quote_token?: { data?: { id?: unknown } } };
    };
    if (row.type !== "pool" || !row.attributes) continue;
    pools.push({
      address: text(row.attributes.address),
      name: text(row.attributes.name),
      liquidityUsd: toUsd(row.attributes.reserve_in_usd),
      volume24hUsd: volume24h(row.attributes.volume_usd),
      quoteTokenId: text(row.relationships?.quote_token?.data?.id),
    });
  }

  const decimals = attr.decimals;
  return {
    found: true,
    name: text(attr.name),
    symbol: text(attr.symbol),
    decimals: typeof decimals === "number" && Number.isInteger(decimals) ? decimals : null,
    logo: text(attr.image_url),
    coinId: text(attr.coingecko_coin_id),
    priceUsd: positiveDecimal(attr.price_usd),
    pools,
  };
}

export function safePoolStats(pools: PoolSnap[]): {
  sellable: boolean;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
} {
  const safe = pools.filter((pool) => pool.quoteTokenId && RELIABLE_QUOTES.has(pool.quoteTokenId));
  if (safe.length === 0) {
    return { sellable: false, liquidityUsd: null, volume24hUsd: null };
  }
  const liquidity = safe
    .map((pool) => pool.liquidityUsd)
    .filter((value): value is number => value != null);
  const volume = safe
    .map((pool) => pool.volume24hUsd)
    .filter((value): value is number => value != null);
  return {
    sellable: true,
    liquidityUsd: liquidity.length ? Math.max(...liquidity) : null,
    volume24hUsd: volume.length ? Math.max(...volume) : null,
  };
}

export function evaluateLiquidity(input: {
  found: boolean;
  allowlisted?: boolean;
  sellable: boolean;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
}): GateResult {
  const stats = { liquidityUsd: input.liquidityUsd, volume24hUsd: input.volume24hUsd };
  if (!input.found) {
    return {
      ok: false,
      ...stats,
      reason: "We couldn't find this coin on Solana. Check the address and try again.",
    };
  }
  if (input.allowlisted) return { ok: true, ...stats };
  if (!input.sellable) {
    return {
      ok: false,
      ...stats,
      reason:
        "This coin isn't in a trading pool with Solana or a dollar coin, so a shop couldn't easily sell it.",
    };
  }
  if (input.liquidityUsd == null) {
    return {
      ok: false,
      ...stats,
      reason: "We couldn't see how much of this coin is available to trade, so we can't accept it.",
    };
  }

  const reasons: string[] = [];
  if (input.liquidityUsd < MIN_POOL_LIQUIDITY_USD) {
    reasons.push(
      `There isn't enough of this coin in its trading pool for a shop to sell it easily. The deepest usable pool has about ${formatUsd(input.liquidityUsd)}. We look for at least ${formatUsd(MIN_POOL_LIQUIDITY_USD)}.`,
    );
  }
  if (input.volume24hUsd == null) {
    reasons.push("We couldn't see how much of this coin was traded in the last day, so we can't accept it.");
  } else if (input.volume24hUsd < MIN_VOLUME_24H_USD) {
    reasons.push(
      `Hardly anyone traded this coin against Solana or a dollar coin in the last day (about ${formatUsd(input.volume24hUsd)}). We look for at least ${formatUsd(MIN_VOLUME_24H_USD)} a day, so the shop isn't stuck holding it.`,
    );
  }
  if (reasons.length > 0) return { ok: false, ...stats, reason: reasons.join(" ") };
  return { ok: true, ...stats };
}
