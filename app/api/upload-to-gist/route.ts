import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json(
    { error: "Recording uploads are unavailable. Use an external recording link." },
    { status: 410 },
  );
}
