"use client";

import { QRCodeSVG } from "qrcode.react";

export function QrCard({ value, caption }: { value: string; caption: string }) {
  return (
    <figure className="qr">
      <QRCodeSVG value={value} size={196} bgColor="#fffaf3" fgColor="#241c16" level="M" includeMargin />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
