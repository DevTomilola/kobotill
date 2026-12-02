import BigNumber from "bignumber.js";
import { encodeURL, createTransfer } from "@solana/pay";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
  type VersionedTransactionResponse,
} from "@solana/web3.js";
import { rpcUrlFor } from "./config";
import type { Cluster } from "./mints";

const connections = new Map<string, Connection>();

export function getConnection(cluster: Cluster): Connection {
  const url = rpcUrlFor(cluster);
  const key = `${cluster}:${url}`;
  let connection = connections.get(key);
  if (!connection) {
    connection = new Connection(url, "confirmed");
    connections.set(key, connection);
  }
  return connection;
}

export async function mintExists(cluster: Cluster, mint: string): Promise<boolean> {
  try {
    const info = await getConnection(cluster).getAccountInfo(new PublicKey(mint), "confirmed");
    return Boolean(info);
  } catch {
    return false;
  }
}

export function paymentMemo(invoiceId: string): string {
  return `KoboTill ${invoiceId}`;
}

export function referenceMarker(payer: PublicKey, reference: PublicKey): TransactionInstruction {
  const instruction = SystemProgram.transfer({
    fromPubkey: payer,
    toPubkey: payer,
    lamports: 0,
  });
  instruction.keys.push({ pubkey: reference, isSigner: false, isWritable: false });
  return instruction;
}

export function transactionIncludesReference(bytes: Uint8Array, reference: string): boolean {
  try {
    const legacy = Transaction.from(bytes);
    return legacy.instructions.some((instruction) =>
      instruction.keys.some((key) => key.pubkey.toBase58() === reference),
    );
  } catch {
    try {
      const versioned = VersionedTransaction.deserialize(bytes);
      return versioned.message.staticAccountKeys.some((key) => key.toBase58() === reference);
    } catch {
      return false;
    }
  }
}

export function serializeTransaction(transaction: Transaction | VersionedTransaction): string {
  const bytes =
    transaction instanceof VersionedTransaction
      ? transaction.serialize()
      : transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
  return Buffer.from(bytes).toString("base64");
}

export async function buildDirectTransfer(input: {
  cluster: Cluster;
  payer: PublicKey;
  recipient: PublicKey;
  amount: string;
  splToken?: PublicKey;
  reference: PublicKey;
  memo: string;
}): Promise<Transaction> {
  return createTransfer(
    getConnection(input.cluster),
    input.payer,
    {
      recipient: input.recipient,
      amount: new BigNumber(input.amount),
      splToken: input.splToken,
      reference: input.reference,
      memo: input.memo,
    },
    { commitment: "confirmed" },
  );
}

export function transferRequestUrl(input: {
  recipient: PublicKey;
  amount: string;
  splToken?: PublicKey;
  reference: PublicKey;
  label: string;
  message: string;
  memo: string;
}): string {
  return encodeURL({
    recipient: input.recipient,
    amount: new BigNumber(input.amount),
    splToken: input.splToken,
    reference: input.reference,
    label: input.label.slice(0, 50),
    message: input.message.slice(0, 80),
    memo: input.memo,
  }).toString();
}

export function transactionRequestUrl(link: URL, label: string): string {
  return encodeURL({ link, label: label.slice(0, 50) }).toString();
}

export function feePayerOf(tx: VersionedTransactionResponse | null): string | null {
  if (!tx) return null;
  const message = tx.transaction.message as {
    staticAccountKeys?: { toBase58(): string }[];
    accountKeys?: ({ toBase58(): string } | string)[];
  };
  const staticKey = message.staticAccountKeys?.[0];
  if (staticKey) return staticKey.toBase58();
  const key = message.accountKeys?.[0];
  if (!key) return null;
  return typeof key === "string" ? key : key.toBase58();
}

export function plainSendError(error: unknown): string {
  const logs = error && typeof error === "object" && "logs" in error ? String(error.logs) : "";
  const text = `${error instanceof Error ? error.message : String(error)}\n${logs}`;
  if (/insufficient funds|insufficient lamports|0x1\b/i.test(text)) {
    return "This wallet doesn't have enough to cover the bill and the small network fee.";
  }
  if (/blockhash|expired/i.test(text)) return "That payment expired before it was sent. Tap pay again.";
  if (/Attempt to debit an account/i.test(text)) return "This wallet doesn't have enough of that coin.";
  if (/TokenAccountNotFound|could not find account/i.test(text)) {
    return "This wallet doesn't have that coin yet.";
  }
  return "The network rejected the payment. Check the wallet balance and try again.";
}

export async function airdropDevnetSol(wallet: string): Promise<string> {
  const recent = airdropTimes();
  const last = recent.get(wallet) ?? 0;
  if (Date.now() - last < 60_000) {
    throw new Error("Wait a minute before asking for more practice Solana.");
  }
  recent.set(wallet, Date.now());
  try {
    return await getConnection("devnet").requestAirdrop(new PublicKey(wallet), 1_000_000_000);
  } catch (error) {
    recent.delete(wallet);
    const message = error instanceof Error ? error.message : "";
    if (/429|airdrop|limit/i.test(message)) {
      throw new Error("The practice faucet is busy. Try the public faucet, or wait a minute.");
    }
    throw new Error("Practice Solana couldn't be added just now. Try the public faucet.");
  }
}

function airdropTimes(): Map<string, number> {
  const globalState = globalThis as typeof globalThis & { __kobotillAirdrops?: Map<string, number> };
  if (!globalState.__kobotillAirdrops) globalState.__kobotillAirdrops = new Map();
  return globalState.__kobotillAirdrops;
}

export function dummyBlockhash(): string {
  return Keypair.generate().publicKey.toBase58();
}
