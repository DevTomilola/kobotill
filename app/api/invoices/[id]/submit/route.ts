import { apiError, apiJson } from "@/lib/api";
import { getInvoice } from "@/lib/db";
import { submitSignedTransaction } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404);
  const body = (await request.json().catch(() => null)) as { transaction?: unknown } | null;
  if (!body || typeof body.transaction !== "string") return apiError("The signed payment was missing.");
  try {
    const signature = await submitSignedTransaction(invoice, body.transaction);
    return apiJson({ signature });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "The payment could not be sent.");
  }
}
