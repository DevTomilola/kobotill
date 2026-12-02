import { describe, expect, it } from "vitest";
import { formatFiat, formatUnitRate } from "../lib/format";

describe("unit rates", () => {
  it("keeps ordinary coin prices as one coin in everyday money", () => {
    expect(formatUnitRate("98450", "NGN", "SOL")).toBe("1 SOL = ₦98,450.00");
    expect(formatUnitRate("1357.17", "NGN", "USDC")).toBe("1 USDC = ₦1,357.17");
    expect(formatUnitRate("0.02", "NGN", "USDC")).toBe("1 USDC = ₦0.02");
    expect(formatUnitRate(100, "GHS", "SOL")).toBe("1 SOL = GH₵100.00");
    expect(formatUnitRate("1", "USD", "USDC")).toBe("1 USDC = $1.00");
  });

  it("flips a tiny price so it does not collapse to zero", () => {
    expect(formatFiat("0.000153846153846", "NGN")).toBe("₦0.00");
    expect(formatUnitRate(1 / 6500, "NGN", "BONK")).toBe("₦1 = 6,500 BONK");
    expect(formatUnitRate("0.0000154", "NGN", "BONK")).toBe("₦1 = 64,935 BONK");
    expect(formatUnitRate("0.00001", "USD", "BONK")).toBe("$1 = 100,000 BONK");
    expect(formatUnitRate("0.004", "NGN", "BONK")).not.toContain("0.00");
  });
});
