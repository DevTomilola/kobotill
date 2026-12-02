import { Keypair, Transaction } from "@solana/web3.js";
import BigNumber from "bignumber.js";
import { encodeURL } from "@solana/pay";
import { describe, expect, it } from "vitest";
import { resolveCoinInput } from "../lib/coins";
import { paymentExpectations } from "../lib/expectations";
import { USDC_MAINNET } from "../lib/mints";
import { memoInstruction, referenceMarker, solTransferInstruction, transactionIncludesReference } from "../lib/solana";

describe("coin choice", () => {
  it("keeps practice USDC and real USDC apart", () => {
    expect(resolveCoinInput("usdc", "devnet")).toMatchObject({ ok: true, kind: "usdc" });
    expect(resolveCoinInput(USDC_MAINNET, "devnet")).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/practice network/i),
    });
    expect(resolveCoinInput("not a coin", "devnet").ok).toBe(false);
  });
});

describe("payment expectations", () => {
  it("accepts the locked coin and the last two Solana QR amounts", () => {
    const expectations = paymentExpectations({
      lockMint: USDC_MAINNET,
      lockKind: "usdc",
      lockSymbol: "USDC",
      lockDecimals: 6,
      lockTokenAmount: "3.140625",
      lockUsdValue: "3.68",
      lockNgnValue: "5000.00",
      lockSettlement: "direct",
      lockMinOutRaw: null,
      solAmount: "0.0201",
      solUsd: "3.68",
      solNgn: "5000.00",
      solPrevAmount: "0.0202",
      solPrevUsd: "3.67",
      solPrevNgn: "5000.00",
    });
    expect(expectations.map((item) => [item.kind, item.amount, item.symbol])).toEqual([
      ["spl", "3.140625", "USDC"],
      ["sol", "0.0201", "SOL"],
      ["sol", "0.0202", "SOL"],
    ]);
  });
});

describe("Solana Pay reference", () => {
  it("builds a Solana payment whose last step is the transfer and whose reference is attached", () => {
    const payer = Keypair.generate().publicKey;
    const recipient = Keypair.generate().publicKey;
    const reference = Keypair.generate().publicKey;
    const memo = memoInstruction("KoboTill bill");
    const transfer = solTransferInstruction({ payer, recipient, lamports: 51_041_138, reference });
    expect(memo.keys).toHaveLength(0);
    expect(memo.data.toString("utf8")).toBe("KoboTill bill");
    expect(transfer.keys.some((key) => key.pubkey.equals(reference) && !key.isSigner)).toBe(true);
    expect(transfer.keys[0].pubkey.equals(payer)).toBe(true);
    expect(transfer.keys[1].pubkey.equals(recipient)).toBe(true);
  });

  it("puts a reference key on a transaction and can find it again", () => {
    const payer = Keypair.generate().publicKey;
    const reference = Keypair.generate().publicKey;
    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: Keypair.generate().publicKey.toBase58(),
    });
    tx.add(referenceMarker(payer, reference));
    const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    expect(transactionIncludesReference(bytes, reference.toBase58())).toBe(true);
    expect(transactionIncludesReference(bytes, Keypair.generate().publicKey.toBase58())).toBe(false);
  });

  it("encodes a transfer request that carries the amount and reference", () => {
    const recipient = Keypair.generate().publicKey;
    const reference = Keypair.generate().publicKey;
    const url = encodeURL({
      recipient,
      amount: new BigNumber("0.0201"),
      reference,
      label: "Ada's Tailoring",
      message: "Ankara dress",
      memo: "KoboTill bill",
    });
    expect(url.toString()).toContain(reference.toBase58());
    expect(url.searchParams.get("amount")).toBe("0.0201");
    expect(url.searchParams.get("memo")).toBe("KoboTill bill");
  });
});
