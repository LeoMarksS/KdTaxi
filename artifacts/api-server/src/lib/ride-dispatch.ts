import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export interface Coordinates {
  latitude: number;
  longitude: number;
}
export interface DispatchSettings {
  enabled: boolean;
  groupSize: number;
  waitSeconds: number;
}
export interface OfferPlan {
  driverIds: string[];
  groupSize: number;
  waitSeconds: number;
  startedAt: number;
}

export const positionMaxAge = 120_000;
export const defaultDispatchSettings: DispatchSettings = {
  enabled: false,
  groupSize: 3,
  waitSeconds: 20,
};

export function isCoordinates(value: unknown): value is Coordinates {
  if (!value || typeof value !== "object") return false;
  const { latitude, longitude } = value as Coordinates;
  return (
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
  );
}

export function distanceSquared(a: Coordinates, b: Coordinates) {
  const radians = Math.PI / 180;
  return (
    Math.sin(((b.latitude - a.latitude) * radians) / 2) ** 2 +
    Math.cos(a.latitude * radians) *
      Math.cos(b.latitude * radians) *
      Math.sin(((b.longitude - a.longitude) * radians) / 2) ** 2
  );
}

export function offerWave(plan: OfferPlan, now = Date.now()) {
  return Math.max(
    0,
    Math.floor((now - plan.startedAt) / (plan.waitSeconds * 1000)),
  );
}

export function canSeeOffer(
  plan: OfferPlan | undefined,
  driverId: string,
  now = Date.now(),
) {
  if (!plan) return true;
  const wave = offerWave(plan, now);
  if (wave >= Math.ceil(plan.driverIds.length / plan.groupSize)) return true;
  const index = plan.driverIds.indexOf(driverId);
  return index >= 0 && index < (wave + 1) * plan.groupSize;
}

export function validDispatchSettings(
  value: unknown,
): value is DispatchSettings {
  if (!value || typeof value !== "object") return false;
  const { enabled, groupSize, waitSeconds } = value as DispatchSettings;
  return (
    typeof enabled === "boolean" &&
    Number.isInteger(groupSize) &&
    groupSize >= 1 &&
    groupSize <= 10 &&
    Number.isInteger(waitSeconds) &&
    waitSeconds >= 5 &&
    waitSeconds <= 120
  );
}

export async function initializeRideDispatch() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS ride_dispatch_settings (
      id integer PRIMARY KEY CHECK(id=1), enabled boolean NOT NULL DEFAULT false,
      group_size integer NOT NULL DEFAULT 3 CHECK(group_size BETWEEN 1 AND 10),
      wait_seconds integer NOT NULL DEFAULT 20 CHECK(wait_seconds BETWEEN 5 AND 120))`);
    await tx.execute(
      sql`INSERT INTO ride_dispatch_settings(id) VALUES(1) ON CONFLICT DO NOTHING`,
    );
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS ride_dispatch_plans (
      ride_id varchar(100) PRIMARY KEY REFERENCES rides(id) ON DELETE CASCADE,
      plan jsonb NOT NULL)`);
    // A ranking only needs to survive restarts while its ride awaits acceptance.
    await tx.execute(sql`DELETE FROM ride_dispatch_plans p USING rides r
      WHERE r.id=p.ride_id AND r.status <> 'waiting'`);
  });
}

export async function getDispatchSettings(
  executor: Pick<typeof db, "execute"> = db,
) {
  const result = await executor.execute(
    sql`SELECT enabled,group_size,wait_seconds FROM ride_dispatch_settings WHERE id=1`,
  );
  const row = result.rows[0];
  if (!row) throw Error("MISSING_DISPATCH_SETTINGS");
  return {
    enabled: row.enabled === true,
    groupSize: Number(row.group_size),
    waitSeconds: Number(row.wait_seconds),
  };
}

export async function saveDispatchSettings(settings: DispatchSettings) {
  await db.execute(sql`UPDATE ride_dispatch_settings SET enabled=${settings.enabled},
    group_size=${settings.groupSize},wait_seconds=${settings.waitSeconds} WHERE id=1`);
}
