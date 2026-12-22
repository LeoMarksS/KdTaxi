import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableColumns, getTableName } from "drizzle-orm";
process.env.DATABASE_URL = "postgres://unused:unused@127.0.0.1:1/unused";
const schema = await import("@workspace/db");
const { parseRideHistoryQuery } = await import("../src/lib/ride-history");
const cursor = (time: string, id = "a") =>
  Buffer.from(JSON.stringify({ time, id })).toString("base64url");
test("histórico rejeita cursor malformado e datas inexistentes", () => {
  for (const before of [
    "",
    [],
    "!",
    cursor("2026-02-30 12:00:00+00"),
    cursor("2026-12-22 25:00:00+00"),
    cursor("invalid"),
    cursor("0000-01-01 12:00:00+00"),
    cursor("2026-12-22 12:00:00+00", "\0"),
  ])
    assert.throws(() => parseRideHistoryQuery({ before }));
  assert.equal(
    parseRideHistoryQuery({ before: cursor("2026-12-22 12:00:00.123456+00") })
      ?.time,
    "2026-12-22 12:00:00.123456+00",
  );
});
test("rotas reais paginam o histórico sem vazar dados e preservam totais, ordem e API legada", async () => {
  const pg = new PGlite();
  const local = drizzle(pg);
  for (const table of [
    schema.users,
    schema.sessions,
    schema.rides,
    schema.chatMessages,
    schema.pricingRules,
  ]) {
    await pg.exec(
      `CREATE TABLE "${getTableName(table)}" (${Object.values(
        getTableColumns(table),
      )
        .map(
          (c) =>
            `"${c.name}" ${c.getSQLType()}${c.primary ? " PRIMARY KEY" : ""}`,
        )
        .join(",")})`,
    );
  }
  for (const method of [
    "select",
    "insert",
    "update",
    "delete",
    "execute",
    "transaction",
  ] as const)
    (schema.db as any)[method] = (local[method] as Function).bind(local);
  for (const [id, mode, token] of [
    ["client", "client", "b"],
    ["driver", "driver", "c"],
    ["outsider", "client", "d"],
    ["admin", "admin", "a"],
  ]) {
    await local
      .insert(schema.users)
      .values({
        id,
        name: id,
        phone: id,
        mode,
        passwordHash: "unused",
        active: true,
        isOnline: true,
        approvalStatus: "approved",
        createdAt: new Date(),
        rating: 0,
        rideCount: 0,
      });
    await local
      .insert(schema.sessions)
      .values({
        userId: id,
        token: token.repeat(64),
        expiresAt: Date.now() + 60000,
      });
  }
  for (let i = 0; i < 45; i++)
    await pg.query(
      `INSERT INTO rides(id,client_id,client_name,client_phone,client_photo,driver_photo,driver_id,origin,destination,vehicle_type,status,price,created_at) VALUES($1,'client','C','secret-phone','private-photo','private-photo','driver','A','B','car','finished',20,$2)`,
      [
        `r${String(i).padStart(3, "0")}`,
        `2026-12-22 12:00:00.${100000 + Math.floor(i / 10)}+00`,
      ],
    );
  for (const [id, status, clientId] of [
    ["cancelled", "cancelled", "client"],
    ["waiting", "waiting", "client"],
    ["active", "accepted", "client"],
    ["foreign", "finished", "outsider"],
  ])
    await local
      .insert(schema.rides)
      .values({
        id,
        status,
        clientId,
        clientName: "C",
        clientPhone: "secret-phone",
        driverId: id === "foreign" ? null : "driver",
        origin: "A",
        destination: "B",
        vehicleType: "car",
        price: 100,
        createdAt: new Date(),
      });
  const { default: app } = await import("../src/app");
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const addr = server.address();
  assert(addr && typeof addr !== "string");
  const base = `http://127.0.0.1:${addr.port}/api`;
  const get = (path: string, token = "b") =>
    fetch(base + path, {
      headers: { Authorization: `Bearer ${token.repeat(64)}` },
    });
  try {
    assert.equal((await fetch(base + "/users/client/rides/page")).status, 401);
    assert.equal((await get("/users/client/rides/page", "d")).status, 403);
    assert.equal((await get("/users/client/rides/page?before=!")).status, 400);
    assert.equal((await get("/users/client/rides/page", "a")).status, 200);
    let page = await (await get("/users/client/rides/page")).json();
    assert.equal(page.rides.length, 20);
    assert.deepEqual(page.summary, { total: 45, totalValue: 900 });
    assert(!JSON.stringify(page).includes("private-photo"));
    assert(!JSON.stringify(page).includes("secret-phone"));
    const ids = page.rides.map((r: any) => r.id);
    await local
      .insert(schema.rides)
      .values({
        id: "new",
        status: "finished",
        clientId: "client",
        clientName: "C",
        clientPhone: "123",
        origin: "A",
        destination: "B",
        vehicleType: "car",
        price: 7,
        createdAt: new Date("2030-01-01T12:00:00Z"),
      });
    while (page.nextCursor) {
      page = await (
        await get(
          "/users/client/rides/page?before=" +
            encodeURIComponent(page.nextCursor),
        )
      ).json();
      assert(page.rides.length <= 20);
      ids.push(...page.rides.map((r: any) => r.id));
    }
    assert.equal(ids.length, 45);
    assert.equal(new Set(ids).size, 45);
    assert(!ids.includes("foreign"));
    assert(!ids.includes("new"));
    assert.equal(ids[0], "r044");
    assert.equal(ids.at(-1), "r000");
    const driverPage = await (
      await get("/users/driver/rides/page", "c")
    ).json();
    assert.equal(driverPage.summary.total, 45);
    const legacy = await (await get("/users/client/rides")).json();
    assert(Array.isArray(legacy));
    assert.equal(legacy.length, 46);
    const active = await (await get("/rides?scope=active")).json();
    assert.deepEqual(active.map((r: any) => r.id).sort(), [
      "active",
      "waiting",
    ]);
    const current = await (
      await get("/rides?scope=active&currentRideId=r000")
    ).json();
    assert.equal(current.length, 3);
    const hidden = await (
      await get("/rides?scope=active&currentRideId=foreign")
    ).json();
    assert.equal(hidden.length, 2);
    assert.equal((await get("/rides?scope=wrong")).status, 400);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    await pg.close();
  }
});
