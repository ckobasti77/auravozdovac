import { NextResponse } from "next/server";

/**
 * Clone stub for the source site's contact endpoint. The production site
 * POSTs form payloads to its own Turnstile-gated CRM API; this local route
 * accepts the payload and reports success without sending email.
 */
export async function POST(request: Request) {
  await request.json().catch(() => null);
  return NextResponse.json({ success: true });
}