import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export async function POST(req: NextRequest) {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  try {
    const { imageBase64, mimeType } = await req.json();

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `You are transcribing a Filipino salon's daily notebook. Extract ALL transactions visible in this image.

Return ONLY a JSON array (no markdown, no explanation). Each item must have:
- date: string in YYYY-MM-DD format (if unclear, use today's date)
- type: "sale" or "expense"
- amount: number in Philippine pesos (digits only, no currency symbols)
- notes: string with any visible note or name (or null)
- services: array of strings for services rendered if it's a sale (e.g. ["Protein","Basic"]) — null for expenses
- category: string for expense category if visible (e.g. "Food","Rent","Utilities") — null for sales
- confidence: "high", "medium", or "low"

Example output:
[
  {"date":"2026-01-15","type":"sale","amount":4500,"notes":"Cel Salas","services":["Protein"],"category":null,"confidence":"high"},
  {"date":"2026-01-15","type":"expense","amount":600,"notes":"Food","services":null,"category":"Food","confidence":"high"}
]`,
            },
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: "high" },
            },
          ],
        },
      ],
      max_tokens: 2000,
    });

    const content = response.choices[0]?.message?.content ?? "[]";
    // Strip markdown code blocks if present
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const items = JSON.parse(cleaned);

    return NextResponse.json({ items });
  } catch (err: unknown) {
    console.error("Transcription error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Transcription failed" },
      { status: 500 }
    );
  }
}
