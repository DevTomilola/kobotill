import { describe, expect, it } from "vitest";
import {
  MIN_POOL_LIQUIDITY_USD,
  MIN_VOLUME_24H_USD,
  evaluateLiquidity,
  parseOnchainToken,
  safePoolStats,
} from "../lib/liquidity";
import { USDC_MAINNET, WRAPPED_SOL } from "../lib/mints";

const safeQuote = `solana_${WRAPPED_SOL}`;
const usdcQuote = `solana_${USDC_MAINNET}`;

function pool(partial: {
  liquidity: number;
  volume: number;
  quote?: string;
  name?: string;
}) {
  return {
    address: "pool",
    name: partial.name ?? "TOKEN / SOL",
    liquidityUsd: partial.liquidity,
    volume24hUsd: partial.volume,
    quoteTokenId: partial.quote ?? safeQuote,
  };
}

describe("liquidity gate", () => {
  it("lets widely used coins through even when the feed is thin", () => {
    const result = evaluateLiquidity({
      found: true,
      allowlisted: true,
      sellable: false,
      liquidityUsd: 0,
      volume24hUsd: 0,
    });
    expect(result.ok).toBe(true);
  });

  it("says plainly when the coin cannot be found", () => {
    const result = evaluateLiquidity({
      found: false,
      sellable: false,
      liquidityUsd: null,
      volume24hUsd: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/couldn't find this coin/i);
  });

  it("refuses a coin that is not paired with Solana or a dollar coin", () => {
    const stats = safePoolStats([
      pool({ liquidity: 5_000_000, volume: 500_000, quote: "solana_scam111" }),
    ]);
    expect(stats.sellable).toBe(false);
    const result = evaluateLiquidity({ found: true, ...stats });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/isn't in a trading pool/i);
  });

  it("refuses a thin pool and a quiet day, and names both problems", () => {
    const result = evaluateLiquidity({
      found: true,
      sellable: true,
      liquidityUsd: 800,
      volume24hUsd: 40,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("$800");
      expect(result.reason).toContain("$40");
      expect(result.reason).toMatch(/isn't enough/i);
      expect(result.reason).toMatch(/Hardly anyone traded/i);
    }
  });

  it("refuses low trading even when the pool is deep", () => {
    const result = evaluateLiquidity({
      found: true,
      sellable: true,
      liquidityUsd: MIN_POOL_LIQUIDITY_USD,
      volume24hUsd: MIN_VOLUME_24H_USD - 1,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/last day/i);
  });

  it("accepts a coin with a deep, active Solana pool", () => {
    const stats = safePoolStats([
      pool({ liquidity: 1_000, volume: 50_000, quote: "solana_scam111", name: "TOKEN / SCAM" }),
      pool({ liquidity: 25_000, volume: 500, quote: safeQuote }),
      pool({ liquidity: 4_000, volume: 9_000, quote: usdcQuote }),
    ]);
    expect(stats).toEqual({ sellable: true, liquidityUsd: 25_000, volume24hUsd: 9_000 });
    expect(evaluateLiquidity({ found: true, ...stats }).ok).toBe(true);
  });

  it("says so when the pool size is missing", () => {
    const result = evaluateLiquidity({
      found: true,
      sellable: true,
      liquidityUsd: null,
      volume24hUsd: 10_000,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/couldn't see how much/i);
  });

  it("reads pool liquidity and volume from a CoinGecko onchain payload", () => {
    const parsed = parseOnchainToken({
      data: {
        attributes: {
          name: "Wojak",
          symbol: "WOJAK",
          decimals: 6,
          image_url: "https://example.com/wojak.png",
          coingecko_coin_id: "wojak-4",
          price_usd: "0.002108045566",
        },
      },
      included: [
        {
          type: "pool",
          attributes: {
            address: "FDrY5i5kuadZ1ik8gPS26qjj9Rw9mpufXMegGC2HNSP7",
            name: "WOJAK / SOL",
            reserve_in_usd: "378242.8559",
            volume_usd: { h24: "196594.914390978" },
          },
          relationships: {
            quote_token: { data: { id: safeQuote, type: "token" } },
          },
        },
      ],
    });
    expect(parsed.found).toBe(true);
    expect(parsed.symbol).toBe("WOJAK");
    expect(parsed.priceUsd).toBe("0.002108045566");
    const stats = safePoolStats(parsed.pools);
    expect(stats.sellable).toBe(true);
    expect(stats.liquidityUsd).toBeCloseTo(378242.8559);
    expect(stats.volume24hUsd).toBeCloseTo(196594.914390978);
    expect(evaluateLiquidity({ found: true, ...stats }).ok).toBe(true);
  });
});
