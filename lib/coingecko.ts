export type CoinGeckoPlan = "demo" | "pro";

export function resolveCoinGeckoAuth(env: { key?: string | null; plan?: string | null }): {
  plan: CoinGeckoPlan;
  baseUrl: string;
  headers: Record<string, string>;
} {
  const plan: CoinGeckoPlan = env.plan?.trim().toLowerCase() === "pro" ? "pro" : "demo";
  const baseUrl =
    plan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers: Record<string, string> = {
    accept: "application/json",
    "user-agent": "KoboTill/1.0",
  };
  const key = env.key?.trim();
  if (key) {
    headers[plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = key;
  }
  return { plan, baseUrl, headers };
}

export function coinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY?.trim());
}

type CacheEntry = { expires: number; value: unknown };
const cache = new Map<string, CacheEntry>();

export function clearCoinGeckoCache(): void {
  cache.clear();
}

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  cache.set(key, { expires: Date.now() + ttlMs, value });
  return value;
}

export class CoinGeckoError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
  }
}

async function cgFetch(path: string): Promise<Response> {
  const { baseUrl, headers } = resolveCoinGeckoAuth({
    key: process.env.COINGECKO_API_KEY,
    plan: process.env.COINGECKO_API_PLAN,
  });
  return fetch(`${baseUrl}${path}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
}

async function cgJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await cgFetch(path);
  } catch {
    throw new CoinGeckoError("We couldn't reach the price service. Try again in a moment.");
  }
  if (response.status === 404) {
    throw new CoinGeckoError("not-found", 404);
  }
  if (response.status === 401 || response.status === 403) {
    throw new CoinGeckoError(
      "The CoinGecko key was refused. Check COINGECKO_API_KEY and COINGECKO_API_PLAN.",
      response.status,
    );
  }
  if (response.status === 429) {
    throw new CoinGeckoError("The price service is busy. Wait a few seconds and try again.", 429);
  }
  if (!response.ok) {
    throw new CoinGeckoError("The price service did not respond. Try again in a moment.", response.status);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new CoinGeckoError("The price service sent a response we couldn't read.");
  }
}

export type SimplePrices = {
  solana: Record<"ngn" | "usd" | "ghs" | "kes", string>;
  "usd-coin": Record<"ngn" | "usd" | "ghs" | "kes", string>;
};

export async function getSimplePrices(): Promise<SimplePrices> {
  return cached("simple-prices", 60_000, async () => {
    const json = await cgJson<Record<string, Record<string, number>>>(
      "/simple/price?ids=solana,usd-coin&vs_currencies=ngn,usd,ghs,kes",
    );
    const read = (id: string, vs: string) => {
      const value = json[id]?.[vs];
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        throw new CoinGeckoError("Today's prices came back incomplete. Try again in a moment.");
      }
      return value.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 15 });
    };
    const currencies = ["ngn", "usd", "ghs", "kes"] as const;
    const solana = {} as SimplePrices["solana"];
    const usdc = {} as SimplePrices["usd-coin"];
    for (const currency of currencies) {
      solana[currency] = read("solana", currency);
      usdc[currency] = read("usd-coin", currency);
    }
    return { solana, "usd-coin": usdc };
  });
}

export async function getCoinLogo(id: "solana" | "usd-coin"): Promise<string | null> {
  return cached(`logo:${id}`, 24 * 60 * 60 * 1000, async () => {
    try {
      const json = await cgJson<{ image?: { large?: string; small?: string } }>(
        `/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
      );
      return json.image?.large || json.image?.small || null;
    } catch {
      return null;
    }
  });
}

export async function getOnchainTokenPayload(address: string): Promise<unknown | null> {
  if (!coinGeckoConfigured()) {
    throw new CoinGeckoError(
      "Checking a coin other than Solana or USDC needs a CoinGecko API key on the server.",
      401,
    );
  }
  return cached(`onchain:${address}`, 120_000, async () => {
    try {
      return await cgJson<unknown>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`,
      );
    } catch (error) {
      if (error instanceof CoinGeckoError && error.status === 404) return null;
      throw error;
    }
  });
}
