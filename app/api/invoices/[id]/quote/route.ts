import { apiError, apiJson } from "@/lib/api";
import { getInvoice } from "@/lib/db";
import { quoteInvoice } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404);
  const mint = new URL(request.url).searchParams.get("mint") || "sol";
  try {
    return apiJson(await quoteInvoice(invoice, mint));
  } catch (error) {
    console.error("quote failed", error instanceof Error ? error.message : error);
    return apiError("We couldn't price this just now. Try again in a moment.", 503);
  }
}
