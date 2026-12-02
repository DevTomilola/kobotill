"use client";

import { useState } from "react";

export function ReceiptActions({ title }: { title: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        return;
      }
    }
    await navigator.clipboard.writeText(url);
    setNote("Receipt link copied.");
  }

  return (
    <div className="actions no-print">
      <button className="button-secondary" type="button" onClick={() => window.print()}>
        Print
      </button>
      <button className="button-ghost" type="button" onClick={share}>
        Share
      </button>
      {note ? <span className="muted">{note}</span> : null}
    </div>
  );
}
