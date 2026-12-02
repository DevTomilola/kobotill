import { apiJson } from "@/lib/api";
import { clusterFromEnv } from "@/lib/config";

export const dynamic = "force-dynamic";

export function GET() {
  return apiJson({ ok: true, cluster: clusterFromEnv() });
}
