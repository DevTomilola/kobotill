export const WRAPPED_SOL = "So11111111111111111111111111111111111111112";
export const USDC_MAINNET = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DEVNET = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const USDT_MAINNET = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

export type Cluster = "devnet" | "mainnet-beta";

export function usdcMint(cluster: Cluster): string {
  return cluster === "mainnet-beta" ? USDC_MAINNET : USDC_DEVNET;
}

export function isAllowlistedMint(mint: string | null | undefined): boolean {
  if (!mint) return false;
  return mint === WRAPPED_SOL || mint === USDC_MAINNET || mint === USDC_DEVNET || mint === USDT_MAINNET;
}
