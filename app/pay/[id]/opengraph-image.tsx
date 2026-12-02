import { ImageResponse } from "next/og";
import { getInvoice } from "@/lib/db";
import { formatFiat } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "KoboTill bill";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = getInvoice(id);
  const amount = invoice ? formatFiat(invoice.amountFiat, invoice.currency) : "KoboTill";
  const shop = invoice?.merchantName ?? "A bill";
  const title = invoice?.title ?? "Pay from your wallet";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#f3ecdf",
          color: "#241c16",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ width: 28, background: "#9d3414" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, flex: 1 }}>
          <div style={{ display: "flex", fontSize: 36, color: "#9d3414" }}>KoboTill</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34, color: "#5e5146" }}>Please pay {shop}</div>
            <div style={{ fontSize: 92, letterSpacing: -2, marginTop: 12 }}>{amount}</div>
            <div style={{ fontSize: 36, marginTop: 8 }}>{title}</div>
          </div>
          <div style={{ fontSize: 28, color: "#5e5146" }}>Open the link to see the amount, then pay from your wallet.</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
