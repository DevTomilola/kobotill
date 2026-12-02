import type { Expectation, Settlement } from "./types";

export type ExpectationSource = {
  lockMint: string | null;
  lockKind: "sol" | "usdc" | "token" | null;
  lockSymbol: string | null;
  lockDecimals: number | null;
  lockTokenAmount: string | null;
  lockUsdValue: string | null;
  lockNgnValue: string | null;
  lockSettlement: Settlement | null;
  lockMinOutRaw: string | null;
  solAmount: string | null;
  solUsd: string | null;
  solNgn: string | null;
  solPrevAmount: string | null;
  solPrevUsd: string | null;
  solPrevNgn: string | null;
};

export function paymentExpectations(invoice: ExpectationSource): Expectation[] {
  const expectations: Expectation[] = [];
  if (invoice.lockTokenAmount && invoice.lockSymbol && invoice.lockKind) {
    expectations.push({
      kind: invoice.lockKind === "sol" ? "sol" : "spl",
      amount: invoice.lockTokenAmount,
      mint: invoice.lockKind === "sol" ? null : invoice.lockMint,
      symbol: invoice.lockSymbol,
      decimals: invoice.lockDecimals ?? (invoice.lockKind === "sol" ? 9 : 6),
      settlement: invoice.lockSettlement ?? "direct",
      usdValue: invoice.lockUsdValue,
      ngnValue: invoice.lockNgnValue,
      minOutRaw: invoice.lockSettlement === "usdc_swap" ? invoice.lockMinOutRaw : null,
    });
  }

  const addSol = (amount: string | null, usdValue: string | null, ngnValue: string | null) => {
    if (!amount) return;
    if (expectations.some((item) => item.kind === "sol" && item.amount === amount)) return;
    expectations.push({
      kind: "sol",
      amount,
      mint: null,
      symbol: "SOL",
      decimals: 9,
      settlement: "direct",
      usdValue,
      ngnValue,
      minOutRaw: null,
    });
  };

  addSol(invoice.solAmount, invoice.solUsd, invoice.solNgn);
  addSol(invoice.solPrevAmount, invoice.solPrevUsd, invoice.solPrevNgn);
  return expectations;
}
