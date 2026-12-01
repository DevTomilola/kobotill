import { describe, expect, it } from "vitest";
import { resolveCoinGeckoAuth } from "../lib/coingecko";

describe("CoinGecko auth", () => {
  it("uses the demo host and header", () => {
    const auth = resolveCoinGeckoAuth({ key: "demo-key", plan: "demo" });
    expect(auth.plan).toBe("demo");
    expect(auth.baseUrl).toBe("https://api.coingecko.com/api/v3");
    expect(auth.headers["x-cg-demo-api-key"]).toBe("demo-key");
    expect(auth.headers["x-cg-pro-api-key"]).toBeUndefined();
  });

  it("uses the pro host and header", () => {
    const auth = resolveCoinGeckoAuth({ key: "pro-key", plan: "PRO" });
    expect(auth.plan).toBe("pro");
    expect(auth.baseUrl).toBe("https://pro-api.coingecko.com/api/v3");
    expect(auth.headers["x-cg-pro-api-key"]).toBe("pro-key");
    expect(auth.headers["x-cg-demo-api-key"]).toBeUndefined();
  });

  it("stays on the demo host when the plan is missing or unknown", () => {
    expect(resolveCoinGeckoAuth({ key: "", plan: "" }).baseUrl).toBe("https://api.coingecko.com/api/v3");
    expect(resolveCoinGeckoAuth({ plan: "enterprise" }).plan).toBe("demo");
    expect(resolveCoinGeckoAuth({ key: "  ", plan: "demo" }).headers["x-cg-demo-api-key"]).toBeUndefined();
  });
});
