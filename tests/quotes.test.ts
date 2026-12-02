import { describe, expect, it } from "vitest";
import {
  divRound,
  formatRawAmount,
  mulRound,
  parseFiatAmount,
  quoteTokenRaw,
  sumScaled,
} from "../lib/quotes";

describe("quote math", () => {
  it("turns naira into SOL and rounds up with the 0.5% cushion", () => {
    const quote = quoteTokenRaw({
      fiatAmount: "5000.00",
      pricePerTokenFiat: "250000",
      decimals: 9,
    });
    expect(quote.raw).toBe(20_100_000n);
    expect(quote.amount).toBe("0.0201");
  });

  it("prices USDC in naira without losing the extra digits", () => {
    const quote = quoteTokenRaw({
      fiatAmount: "5000",
      pricePerTokenFiat: "1600",
      decimals: 6,
    });
    expect(quote.raw).toBe(3_140_625n);
    expect(quote.amount).toBe("3.140625");
  });

  it("never rounds a payment down", () => {
    const quote = quoteTokenRaw({
      fiatAmount: "100.00",
      pricePerTokenFiat: "3",
      decimals: 6,
      bufferBps: 0,
    });
    expect(quote.raw).toBe(33_333_334n);
    expect(quote.amount).toBe("33.333334");
  });

  it("rejects a missing or zero price", () => {
    expect(() =>
      quoteTokenRaw({ fiatAmount: "10.00", pricePerTokenFiat: "0", decimals: 6, bufferBps: 0 }),
    ).toThrow(/price/i);
  });

  it("rejects a zero bill", () => {
    expect(() => parseFiatAmount("0")).toThrow(/greater than zero/i);
    expect(() => parseFiatAmount("-5")).toThrow(/two decimal places/i);
  });

  it("accepts everyday naira typing", () => {
    expect(parseFiatAmount("₦5,000.50")).toBe("5000.50");
    expect(parseFiatAmount("5000")).toBe("5000.00");
  });

  it("converts a bill into dollars and back into naira", () => {
    expect(divRound("5000.00", "1357.22", 2)).toBe("3.68");
    expect(mulRound("3.68", "1357.22", 2)).toBe("4994.57");
  });

  it("formats raw token amounts and sums fiat", () => {
    expect(formatRawAmount(1_000_000_000n, 9)).toBe("1");
    expect(formatRawAmount(20_100_000n, 9)).toBe("0.0201");
    expect(sumScaled(["10.50", "2.25"], 2)).toBe("12.75");
  });
});
