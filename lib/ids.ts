import { randomBytes } from "crypto";
import { Keypair } from "@solana/web3.js";

export function newInvoiceId(): string {
  return randomBytes(9).toString("base64url");
}

export function newShopKey(): string {
  return `shop_${randomBytes(16).toString("hex")}`;
}

export function isShopKey(value: string): boolean {
  return /^shop_[a-f0-9]{32}$/.test(value);
}

export function newReference(): string {
  return Keypair.generate().publicKey.toBase58();
}
