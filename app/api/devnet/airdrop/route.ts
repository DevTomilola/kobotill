import { PublicKey } from "@solana/web3.js";
import { apiError, apiJson } from "@/lib/api";
import { clusterFromEnv } from "@/lib/config";
import { airdropDevnetSol } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (clusterFromEnv() !== "devnet") {
    return apiError("Practice Solana is only added on the practice network.");
  }
  const body = (await request.json().catch(() => null)) as { wallet?: unknown } | null;
  let wallet = "";
  try {
    wallet = new PublicKey(typeof body?.wallet === "string" ? body.wallet.trim() : "").toBase58();
  } catch {
    return apiError("Connect a wallet first.");
  }
  try {
    const signature = await airdropDevnetSol(wallet);
    return apiJson({ signature });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Practice Solana couldn't be added.");
  }
}
