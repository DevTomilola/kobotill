import { apiError, apiJson } from "@/lib/api";
import { getInvoice } from "@/lib/db";
import { armSolInvoice } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404);
  try {
    const armed = await armSolInvoice(invoice);
    if (!armed.ok || !("transferUrl" in armed)) return apiJson(armed);
    return apiJson({
      ok: true,
      symbol: armed.symbol,
      tokenAmount: armed.tokenAmount,
      priceLabel: armed.priceLabel,
      transferUrl: armed.transferUrl,
      expiresAt: armed.expiresAt,
      settlementNote: armed.settlementNote,
    });
  } catch (error) {
    console.error("arm failed", error instanceof Error ? error.message : error);
    return apiError("The wallet QR will appear once prices load.", 503);
  }
}
