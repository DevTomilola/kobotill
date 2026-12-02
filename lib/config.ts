import type { Cluster } from "./mints";

const DEVNET_RPC = "https://api.devnet.solana.com";
const MAINNET_RPC = "https://api.mainnet-beta.solana.com";

export function clusterFromEnv(): Cluster {
  return process.env.SOLANA_CLUSTER?.trim() === "mainnet-beta" ? "mainnet-beta" : "devnet";
}

export function browserRpcUrl(cluster: Cluster): string {
  return cluster === "mainnet-beta" ? MAINNET_RPC : DEVNET_RPC;
}

export function rpcUrlFor(cluster: Cluster): string {
  const configured = process.env.SOLANA_RPC_URL?.trim();
  if (configured && clusterFromEnv() === cluster) return configured;
  return browserRpcUrl(cluster);
}

export function settleToUsdc(cluster: Cluster): boolean {
  const flag = (process.env.SETTLE_TO_USDC || "auto").trim().toLowerCase();
  if (flag === "false") return false;
  if (flag === "true" || flag === "auto") return cluster === "mainnet-beta";
  return cluster === "mainnet-beta";
}

export function appUrlFromEnv(): string | null {
  const value = process.env.APP_URL?.trim();
  return value ? value.replace(/\/$/, "") : null;
}
