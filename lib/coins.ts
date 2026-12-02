import { PublicKey } from "@solana/web3.js";
import type { Cluster } from "./mints";
import { USDC_DEVNET, USDC_MAINNET, WRAPPED_SOL, usdcMint } from "./mints";

export type ResolvedCoin =
  | {
      ok: true;
      kind: "sol";
      mint: null;
      symbol: "SOL";
      name: "Solana";
      decimals: 9;
    }
  | {
      ok: true;
      kind: "usdc";
      mint: string;
      symbol: "USDC";
      name: "USDC";
      decimals: 6;
    }
  | { ok: true; kind: "token"; mint: string }
  | { ok: false; reason: string };

export function resolveCoinInput(input: string, cluster: Cluster): ResolvedCoin {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed) {
    return { ok: false, reason: "Paste the coin address first." };
  }
  if (lower === "sol" || trimmed === WRAPPED_SOL) {
    return { ok: true, kind: "sol", mint: null, symbol: "SOL", name: "Solana", decimals: 9 };
  }
  if (lower === "usdc" || trimmed === usdcMint(cluster)) {
    return {
      ok: true,
      kind: "usdc",
      mint: usdcMint(cluster),
      symbol: "USDC",
      name: "USDC",
      decimals: 6,
    };
  }
  if (trimmed === USDC_MAINNET && cluster === "devnet") {
    return {
      ok: false,
      reason: "That is the real USDC address. On the practice network, choose the USDC button instead.",
    };
  }
  if (trimmed === USDC_DEVNET && cluster === "mainnet-beta") {
    return {
      ok: false,
      reason: "That address is practice USDC. Choose USDC to pay with the real dollar coin.",
    };
  }
  try {
    const mint = new PublicKey(trimmed).toBase58();
    return { ok: true, kind: "token", mint };
  } catch {
    return {
      ok: false,
      reason: "That doesn't look like a Solana coin address. It's a long code you copy from the coin's page.",
    };
  }
}
