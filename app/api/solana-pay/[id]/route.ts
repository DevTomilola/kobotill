import { apiError, solanaPayCors } from "@/lib/api";
import { getInvoice } from "@/lib/db";
import { originFromRequest } from "@/lib/origin";
import { buildSolanaPayTransaction } from "@/lib/payments";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return new Response(null, { status: 204, headers: solanaPayCors });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404, solanaPayCors);
  const origin = originFromRequest(request);
  return Response.json(
    { label: invoice.merchantName, icon: `${origin}/icon` },
    { headers: solanaPayCors },
  );
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = getInvoice(id);
  if (!invoice) return apiError("We couldn't find that bill.", 404, solanaPayCors);
  const body = (await request.json().catch(() => ({}))) as { account?: unknown; mint?: unknown };
  const url = new URL(request.url);
  const requested = typeof body.mint === "string" && body.mint.trim() ? body.mint.trim() : url.searchParams.get("mint");
  const mint =
    requested ||
    (invoice.lockKind === "token" || invoice.lockKind === "usdc" ? invoice.lockMint : null) ||
    invoice.lockKind ||
    "sol";
  if (typeof body.account !== "string") {
    return apiError("Tell us which wallet is paying.", 400, solanaPayCors);
  }
  try {
    const built = await buildSolanaPayTransaction(invoice, body.account, mint);
    return Response.json(
      { transaction: built.transaction, message: built.message },
      { headers: solanaPayCors },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "The payment could not be prepared.";
    return apiError(message, 400, solanaPayCors);
  }
}
