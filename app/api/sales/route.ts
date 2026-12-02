import { apiError, apiJson, shopKeyFrom } from "@/lib/api";
import { listInvoices, toPublicInvoice } from "@/lib/db";
import { sumScaled } from "@/lib/quotes";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const key = shopKeyFrom(request);
  if (!key) return apiError("Paste your shop key to see your bills.", 401);
  const invoices = listInvoices(key).map(toPublicInvoice);
  const paid = invoices.filter((invoice) => invoice.status === "paid");
  const groups = new Map<string, string[]>();
  for (const invoice of paid) {
    const amounts = groups.get(invoice.currency) ?? [];
    amounts.push(invoice.amountFiat);
    groups.set(invoice.currency, amounts);
  }
  return apiJson({
    invoices,
    totals: [...groups.entries()].map(([currency, amounts]) => ({
      currency,
      fiat: sumScaled(amounts, 2),
      count: amounts.length,
    })),
    ngnCollected: sumScaled(
      paid.map((invoice) => invoice.paidNgnValue || "0.00"),
      2,
    ),
  });
}
