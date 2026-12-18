import { NextResponse } from "next/server";

export const authHeaders = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

const allowedOrigins = new Set([
  "https://shopsplit.in",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
]);

export function validateOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  if (
    !origin ||
    origin !== requestOrigin ||
    !allowedOrigins.has(origin)
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid request origin.",
      },
      {
        status: 403,
        headers: authHeaders,
      }
    );
  }

  return null;
}
