import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const { createSessionStorage } = createRequire(import.meta.url)(
  "../../kd-taxi/lib/session-storage-core.ts",
) as typeof import("../../kd-taxi/lib/session-storage-core");
function store(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: async (k: string) => {
      data.delete(k);
    },
  };
}
test("migra o login antigo antes de remover a cópia desprotegida", async () => {
  const old = store({ kd_token: "existing" }),
    secure = store();
  const storage = createSessionStorage(old, secure);
  assert.equal(await storage.read(), "existing");
  assert.equal(secure.data.get("kd_token"), "existing");
  assert(!old.data.has("kd_token"));
  old.data.set("kd_token", "stale");
  assert.equal(await storage.read(), "existing");
  assert(!old.data.has("kd_token"));
});
test("falhas nativas não usam armazenamento comum como alternativa e preservam a migração para nova tentativa", async () => {
  const old = store({ kd_token: "existing" }),
    secure = store();
  secure.setItem = async () => {
    throw Error("device locked");
  };
  const storage = createSessionStorage(old, secure);
  await assert.rejects(storage.read());
  assert.equal(old.data.get("kd_token"), "existing");
  await assert.rejects(storage.write("new"));
  assert.equal(old.data.get("kd_token"), "existing");
  secure.getItem = async () => {
    throw Error("unavailable");
  };
  await assert.rejects(storage.read());
});
test("logout bloqueia restauração mesmo se a exclusão nativa falhar; um novo login pode substituir a sessão", async () => {
  const old = store({ kd_token: "legacy" }),
    secure = store({ kd_token: "protected" });
  secure.removeItem = async () => {
    throw Error("unavailable");
  };
  const storage = createSessionStorage(old, secure);
  await assert.rejects(storage.clear());
  assert(!old.data.has("kd_token"));
  assert.equal(await storage.read(), null);
  await storage.write("next");
  assert.equal(await storage.read(), "next");
});
test("logout aguarda gravação pendente e não ressuscita login após reabrir", async () => {
  const old = store(),
    secure = store();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const save = secure.setItem;
  secure.setItem = async (k, v) => {
    await pending;
    await save(k, v);
  };
  const storage = createSessionStorage(old, secure);
  const login = storage.write("token");
  const logout = storage.clear();
  release();
  await Promise.all([login, logout]);
  assert.equal(await createSessionStorage(old, secure).read(), null);
  assert(!secure.data.has("kd_token"));
});
test("preview Web mantém login e logout sem carregar módulo nativo", async () => {
  const old = store();
  const storage = createSessionStorage(old);
  await storage.write("web");
  assert.equal(await storage.read(), "web");
  await storage.clear();
  assert.equal(await storage.read(), null);
});
