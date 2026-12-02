import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { getInvoice } from "@/lib/db";
import { formatFiat } from "@/lib/format";
import { fallbackOgPng, previewText } from "@/lib/og-fallback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "KoboTill bill";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontPromise = readFile(new URL("../../../assets/fonts/NotoSans-Regular.ttf", import.meta.url));

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await renderBillPng(id);
    return pngResponse(body, "public, max-age=300, stale-while-revalidate=86400");
  } catch (error) {
    console.error("preview image failed", error instanceof Error ? error.message : error);
    return pngResponse(fallbackOgPng(), "public, max-age=60");
  }
}

async function renderBillPng(id: string): Promise<ArrayBuffer> {
  const invoice = getInvoice(id);
  const amount = invoice ? formatFiat(invoice.amountFiat, invoice.currency) : "KoboTill";
  const shop = previewText(invoice?.merchantName ?? "A shop", 42);
  const title = previewText(invoice?.title ?? "Pay from your wallet", 48);
  const font = await fontPromise;
  const image = new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          background: "#f3ecdf",
          color: "#241c16",
          fontFamily: "Noto Sans",
        }}
      >
        <div style={{ width: "28px", height: "630px", background: "#9d3414", display: "flex" }} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "72px",
            width: "1100px",
          }}
        >
          <div style={{ display: "flex", fontSize: 36, color: "#9d3414" }}>KoboTill</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 34, color: "#5e5146" }}>{`Please pay ${shop}`}</div>
            <div style={{ display: "flex", fontSize: 84, marginTop: 16, color: "#241c16" }}>{amount}</div>
            <div style={{ display: "flex", fontSize: 36, marginTop: 12, color: "#241c16" }}>{title}</div>
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#5e5146" }}>
            Open the link to see the amount, then pay from your wallet.
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: "Noto Sans", data: font, weight: 400, style: "normal" }],
    },
  );
  // Draw the PNG before sending it. A failure inside the image stream otherwise
  // drops the connection, which the gateway reports as 502.
  return image.arrayBuffer();
}

function pngResponse(body: ArrayBuffer | Buffer, cacheControl: string): Response {
  const bytes = body instanceof ArrayBuffer ? body : new Uint8Array(body);
  return new Response(bytes, {
    headers: {
      "content-type": "image/png",
      "cache-control": cacheControl,
    },
  });
}
