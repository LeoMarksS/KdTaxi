import { db, rides } from "@workspace/db";
import { and, desc, eq, getTableColumns, or, sql } from "drizzle-orm";

export function parseRideHistoryQuery(query: Record<string, unknown>) {
  if (query.before === undefined) return undefined;
  try {
    if (
      typeof query.before !== "string" ||
      query.before.length > 1000 ||
      !/^[A-Za-z0-9_-]+$/.test(query.before)
    )
      throw Error();
    const value = JSON.parse(
      Buffer.from(query.before, "base64url").toString(),
    ) as { time: string; id: string };
    if (
      !value ||
      typeof value.time !== "string" ||
      value.time.length > 50 ||
      !/^\d{4}-\d{2}-\d{2}[ T]([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(
        value.time,
      ) ||
      value.time.startsWith("0000-") ||
      !Number.isFinite(Date.parse(value.time)) ||
      new Date(value.time.slice(0, 10) + "T00:00:00Z")
        .toISOString()
        .slice(0, 10) !== value.time.slice(0, 10) ||
      typeof value.id !== "string" ||
      !value.id ||
      value.id.length > 100 ||
      value.id.includes("\0")
    )
      throw Error();
    return value;
  } catch {
    throw new Error("Página de corridas inválida.");
  }
}

export async function getRideHistoryPage(
  userId: string,
  before: ReturnType<typeof parseRideHistoryQuery>,
  database = db,
) {
  return database.transaction(
    async (tx) => {
      const scope = and(
        eq(rides.status, "finished"),
        or(eq(rides.clientId, userId), eq(rides.driverId, userId)),
      );
      const records = await tx
        .select({
          ...getTableColumns(rides),
          clientPhoto: sql<string | null>`null`,
          driverPhoto: sql<string | null>`null`,
          clientPhone: sql<string>`''`,
          cursorTime: sql<string>`${rides.createdAt}::text`,
        })
        .from(rides)
        .where(
          and(
            scope,
            before
              ? sql`(${rides.createdAt},${rides.id}) < (${before.time}::timestamptz,${before.id})`
              : undefined,
          ),
        )
        .orderBy(desc(rides.createdAt), desc(rides.id))
        .limit(21);
      const page = records.slice(0, 20);
      const last = page.at(-1);
      const [summary] = before
        ? []
        : await tx
            .select({
              total: sql<number>`count(*)::int`,
              totalValue: sql<number>`coalesce(sum(${rides.price}),0)::float8`,
            })
            .from(rides)
            .where(scope);
      return {
        records: page.map(({ cursorTime: _, ...r }) => r),
        nextCursor:
          records.length > 20 && last
            ? Buffer.from(
                JSON.stringify({ time: last.cursorTime, id: last.id }),
              ).toString("base64url")
            : null,
        summary,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
