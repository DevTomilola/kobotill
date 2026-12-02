import { PublicKey } from "@solana/web3.js";
import { apiError, apiJson } from "@/lib/api";
import { clusterFromEnv } from "@/lib/config";
import { insertInvoice, toPublicInvoice } from "@/lib/db";
import { isCurrency } from "@/lib/format";
import { isShopKey, newInvoiceId, newReference, newShopKey } from "@/lib/ids";
import { QuoteError, parseFiatAmount } from "@/lib/quotes";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    merchantName?: unknown;
    title?: unknown;
    currency?: unknown;
    amount?: unknown;
    wallet?: unknown;
    merchantKey?: unknown;
  } | null;
  if (!body) return apiError("The bill couldn't be read.");

  const merchantName = clean(body.merchantName, 60);
  const title = clean(body.title, 80);
  if (merchantName.length < 2) return apiError("Add the shop or your name.");
  if (title.length < 2) return apiError("Add what this payment is for.");
  if (typeof body.currency !== "string" || !isCurrency(body.currency)) {
    return apiError("Choose naira, cedis, shillings, or dollars.");
  }

  let amountFiat: string;
  try {
    amountFiat = parseFiatAmount(typeof body.amount === "string" ? body.amount : "");
  } catch (error) {
    return apiError(error instanceof QuoteError ? error.message : "Enter the amount.");
  }

  let wallet: string;
  try {
    wallet = new PublicKey(typeof body.wallet === "string" ? body.wallet.trim() : "").toBase58();
  } catch {
    return apiError("That wallet address doesn't look right. Copy the full address from Phantom or Solflare.");
  }

  const provided = typeof body.merchantKey === "string" ? body.merchantKey.trim() : "";
  if (provided && !isShopKey(provided)) return apiError("That shop key doesn't look right.");
  const merchantKey = provided || newShopKey();
  const invoice = insertInvoice({
    id: newInvoiceId(),
    merchantKey,
    merchantName,
    merchantWallet: wallet,
    title,
    currency: body.currency,
    amountFiat,
    reference: newReference(),
    cluster: clusterFromEnv(),
  });

  return apiJson({
    invoice: toPublicInvoice(invoice),
    merchantKey,
    payPath: `/pay/${invoice.id}`,
    billPath: `/bill/${invoice.id}`,
  }, 201);
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}
