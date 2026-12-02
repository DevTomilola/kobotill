import { isShopKey } from "./ids";

export function apiError(message: string, status = 400, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function apiJson(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function shopKeyFrom(request: Request): string | null {
  const key = request.headers.get("x-shop-key")?.trim() ?? "";
  return isShopKey(key) ? key : null;
}

export const solanaPayCors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, solana-pay-protocol",
  "cache-control": "no-store",
};
