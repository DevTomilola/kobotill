import {
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type AddressLookupTableAccount,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { decimalToScaled } from "./quotes";
import { USDC_MAINNET } from "./mints";
import { getConnection } from "./solana";

type JupiterInstruction = {
  programId: string;
  accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
  data: string;
};

type JupiterQuote = {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string | number;
  [key: string]: unknown;
};

export type SwapBuilt = {
  tx: VersionedTransaction;
  outAmount: string;
  minOutRaw: string;
};

export type SwapFallback = { fallback: string };

function jupiterBase(): string {
  return (process.env.JUPITER_API_BASE || "https://lite-api.jup.ag/swap/v1").replace(/\/$/, "");
}

function jupiterHeaders(): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json" };
  const key = process.env.JUPITER_API_KEY?.trim();
  if (key) headers["x-api-key"] = key;
  return headers;
}

function impactFraction(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed > 1 ? parsed / 100 : parsed;
}

function toInstruction(instruction: JupiterInstruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(instruction.programId),
    keys: instruction.accounts.map((account) => ({
      pubkey: new PublicKey(account.pubkey),
      isSigner: account.isSigner,
      isWritable: account.isWritable,
    })),
    data: Buffer.from(instruction.data, "base64"),
  });
}

export async function tryBuildUsdcSwap(input: {
  payer: PublicKey;
  merchant: PublicKey;
  inputMint: string;
  amountRaw: string;
  billUsd: string;
  reference: PublicKey;
}): Promise<SwapBuilt | SwapFallback> {
  const unavailable = "We couldn't switch this into USDC, so the shop will receive the coin itself.";
  try {
    const quoteUrl = new URL(`${jupiterBase()}/quote`);
    quoteUrl.searchParams.set("inputMint", input.inputMint);
    quoteUrl.searchParams.set("outputMint", USDC_MAINNET);
    quoteUrl.searchParams.set("amount", input.amountRaw);
    quoteUrl.searchParams.set("slippageBps", "100");
    quoteUrl.searchParams.set("restrictIntermediateTokens", "true");
    const quoteResponse = await fetch(quoteUrl, {
      headers: jupiterHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!quoteResponse.ok) return { fallback: unavailable };
    const quote = (await quoteResponse.json()) as JupiterQuote;
    if (impactFraction(quote.priceImpactPct) > 0.05) {
      return {
        fallback: "Switching this coin into dollars would move the price too much, so the shop will receive the coin itself.",
      };
    }
    const outAmount = BigInt(quote.outAmount);
    const billRaw = decimalToScaled(input.billUsd, 6);
    const minimum = (billRaw * 90n) / 100n;
    if (outAmount < minimum) {
      return {
        fallback: "The dollar amount from a switch is too low to cover this bill, so the shop will receive the coin itself.",
      };
    }

    const usdc = new PublicKey(USDC_MAINNET);
    const destination = getAssociatedTokenAddressSync(usdc, input.merchant, true, TOKEN_PROGRAM_ID);
    const swapResponse = await fetch(`${jupiterBase()}/swap-instructions`, {
      method: "POST",
      headers: { ...jupiterHeaders(), "content-type": "application/json" },
      body: JSON.stringify({
        userPublicKey: input.payer.toBase58(),
        quoteResponse: quote,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: false,
        destinationTokenAccount: destination.toBase58(),
        trackingAccount: input.reference.toBase58(),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!swapResponse.ok) return { fallback: unavailable };
    const body = (await swapResponse.json()) as {
      computeBudgetInstructions?: JupiterInstruction[];
      setupInstructions?: JupiterInstruction[];
      swapInstruction?: JupiterInstruction;
      cleanupInstruction?: JupiterInstruction | null;
      otherInstructions?: JupiterInstruction[];
      addressLookupTableAddresses?: string[];
    };
    if (!body.swapInstruction) return { fallback: unavailable };

    const connection = getConnection("mainnet-beta");
    const lookups: AddressLookupTableAccount[] = [];
    for (const address of body.addressLookupTableAddresses ?? []) {
      const found = await connection.getAddressLookupTable(new PublicKey(address));
      if (!found.value) return { fallback: unavailable };
      lookups.push(found.value);
    }
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    const instructions = [
      ...(body.computeBudgetInstructions ?? []).map(toInstruction),
      createAssociatedTokenAccountIdempotentInstruction(
        input.payer,
        destination,
        input.merchant,
        usdc,
        TOKEN_PROGRAM_ID,
      ),
      ...(body.setupInstructions ?? []).map(toInstruction),
      toInstruction(body.swapInstruction),
      ...(body.cleanupInstruction ? [toInstruction(body.cleanupInstruction)] : []),
      ...(body.otherInstructions ?? []).map(toInstruction),
    ];
    const message = new TransactionMessage({
      payerKey: input.payer,
      recentBlockhash: blockhash,
      instructions,
    }).compileToV0Message(lookups);
    const minOutRaw = quote.otherAmountThreshold && /^\d+$/.test(quote.otherAmountThreshold)
      ? quote.otherAmountThreshold
      : minimum.toString();
    return {
      tx: new VersionedTransaction(message),
      outAmount: quote.outAmount,
      minOutRaw,
    };
  } catch (error) {
    console.error("jupiter swap skipped", error instanceof Error ? error.message : error);
    return { fallback: unavailable };
  }
}
