import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const { createRideHistoryPager } = createRequire(import.meta.url)(
  "../../kd-taxi/lib/ride-history-pages.ts",
) as typeof import("../../kd-taxi/lib/ride-history-pages");
const ride = (id: string) => ({ id, createdAt: "2026-12-22T12:00:00Z" });
test("histórico mescla páginas, preserva total completo e permite repetir página após falha", async () => {
  let state: any;
  let calls = 0;
  const pager = createRideHistoryPager(
    () => "user:token",
    async (before) => {
      calls++;
      if (!before)
        return {
          rides: [ride("c"), ride("b")],
          nextCursor: "older",
          summary: { total: 3, totalValue: 60 },
        };
      if (calls === 2) throw Error("offline");
      return { rides: [ride("b"), ride("a")], nextCursor: null };
    },
    (next) => {
      state = next;
    },
  );
  await pager.load();
  assert.equal(state.total, 3);
  assert.equal(state.rides.length, 2);
  await pager.load(true);
  assert(state.error);
  assert.equal(state.nextCursor, "older");
  assert.equal(state.rides.length, 2);
  await pager.load(true);
  assert.deepEqual(
    state.rides.map((r: any) => r.id),
    ["c", "b", "a"],
  );
  assert.equal(state.totalValue, 60);
  assert.equal(state.nextCursor, null);
  assert(!state.error);
  await pager.load(true);
  assert.equal(calls, 3);
});
test("respostas atrasadas não restauram dados após logout nem substituem uma atualização mais nova", async () => {
  let session: string | null = "first";
  let state: any;
  let release!: (value: any) => void;
  let calls = 0;
  const pager = createRideHistoryPager(
    () => session,
    async () => {
      if (++calls === 1)
        return new Promise((resolve) => {
          release = resolve;
        });
      return {
        rides: [ride("new")],
        nextCursor: null,
        summary: { total: 1, totalValue: 10 },
      };
    },
    (next) => {
      state = next;
    },
  );
  const stale = pager.load();
  await pager.load();
  release({ rides: [ride("old")], nextCursor: null });
  await stale;
  assert.deepEqual(
    state.rides.map((r: any) => r.id),
    ["new"],
  );
  pager.reset();
  session = null;
  await pager.load();
  assert.equal(state.rides.length, 0);
});
