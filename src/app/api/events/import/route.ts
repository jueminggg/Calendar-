import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const importSchema = z.object({
  source: z.enum(["screenshot", "ics"]).default("screenshot"),
  events: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        location: z.string().optional(),
        startAt: z.string(),
        endAt: z.string(),
        allDay: z.boolean().optional(),
      }),
    )
    .min(1),
});

/** Bulk-creates native events, from reviewed screenshot drafts or a calendar file. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { source } = parsed.data;
  let events = parsed.data.events;

  // The same file is easy to import twice -- a retry, or a second device -- so
  // events already here are skipped. Screenshot drafts were each reviewed by
  // hand, so those are added exactly as asked.
  if (source === "ics") {
    const existing = await prisma.event.findMany({
      where: { userId: session.userId, source: "NATIVE", startAt: { in: events.map((e) => new Date(e.startAt)) } },
      select: { title: true, startAt: true, endAt: true },
    });
    const key = (title: string, startAt: Date, endAt: Date) => JSON.stringify([title, startAt.getTime(), endAt.getTime()]);
    const seen = new Set(existing.map((e) => key(e.title, e.startAt, e.endAt)));
    events = events.filter((e) => {
      const k = key(e.title, new Date(e.startAt), new Date(e.endAt));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  const { count } = await prisma.event.createMany({
    data: events.map((e) => ({
      userId: session.userId,
      source: "NATIVE" as const,
      importedVia: source,
      title: e.title,
      description: e.description,
      location: e.location,
      startAt: new Date(e.startAt),
      endAt: new Date(e.endAt),
      allDay: e.allDay ?? false,
      status: "CONFIRMED" as const,
    })),
  });

  return NextResponse.json({ count, skipped: parsed.data.events.length - count });
}
