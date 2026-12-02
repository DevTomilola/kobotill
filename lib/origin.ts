import { headers } from "next/headers";
import { appUrlFromEnv } from "./config";

export async function requestOrigin(): Promise<string> {
  const configured = appUrlFromEnv();
  if (configured) return configured;
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") || headerList.get("host") || "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function originFromRequest(request: Request): string {
  const configured = appUrlFromEnv();
  if (configured) return configured;
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host") || url.host;
  const proto = request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
