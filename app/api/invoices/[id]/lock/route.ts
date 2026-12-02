import { apiError, apiJson } from "@/lib/api";
import { getInvoice } from "@/lib/db";
import { originFromRequest } from "@/lib/origin";
import { lockInvoice } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404);
  const body = (await request.json().catch(() => ({}))) as { mint?: unknown };
  const mint = typeof body.mint === "string" && body.mint.trim() ? body.mint.trim() : "sol";
  try {
    return apiJson(await lockInvoice(invoice, mint, originFromRequest(request)));
  } catch (error) {
    console.error("lock failed", error instanceof Error ? error.message : error);
    return apiError("We couldn't prepare this payment. Try again in a moment.", 503);
  }
}
