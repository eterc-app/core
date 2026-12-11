import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    source: "demo",
    total: 3,
    items: [
      { name: "Alpha", value: 3 },
      { name: "Beta", value: 5 },
      { name: "Gamma", value: 8 },
    ],
  });
}
