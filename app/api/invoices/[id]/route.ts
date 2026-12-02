import { apiError, apiJson } from "@/lib/api";
import { getInvoice, toPublicInvoice } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404);
  return apiJson({ invoice: toPublicInvoice(invoice) });
}
