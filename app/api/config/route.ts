import { apiJson } from "@/lib/api";
import { coinGeckoConfigured } from "@/lib/coingecko";
import { browserRpcUrl, clusterFromEnv, settleToUsdc } from "@/lib/config";

export const dynamic = "force-dynamic";

export function GET() {
  const cluster = clusterFromEnv();
  return apiJson({
    cluster,
    rpcUrl: browserRpcUrl(cluster),
    settleToUsdc: settleToUsdc(cluster),
    onchainChecks: coinGeckoConfigured(),
  });
}
