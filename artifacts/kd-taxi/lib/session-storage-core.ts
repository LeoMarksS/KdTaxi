export interface SessionKeyStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
const TOKEN = "kd_token";
const REVOKED = "kd_session_revoked";

/** Serialize migration, login and logout so a late write cannot restore a logged-out session. */
export function createSessionStorage(
  legacy: SessionKeyStore,
  secure?: SessionKeyStore,
) {
  let pending: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = pending.then(task);
    pending = result.catch(() => {});
    return result;
  }
  return {
    read: () =>
      enqueue(async () => {
        if (!secure) return legacy.getItem(TOKEN);
        // A non-secret tombstone prevents restoring a token if native deletion failed at logout.
        if ((await legacy.getItem(REVOKED)) === "1") return null;
        const protectedToken = await secure.getItem(TOKEN);
        if (protectedToken) {
          await legacy.removeItem(TOKEN);
          return protectedToken;
        }
        const oldToken = await legacy.getItem(TOKEN);
        if (!oldToken) return null;
        // Never delete the previous login before its protected write succeeds.
        await secure.setItem(TOKEN, oldToken);
        await legacy.removeItem(TOKEN);
        return oldToken;
      }),
    write: (token: string) =>
      enqueue(async () => {
        if (!secure) {
          await legacy.setItem(TOKEN, token);
          return;
        }
        await secure.setItem(TOKEN, token);
        await legacy.removeItem(TOKEN);
        await legacy.removeItem(REVOKED);
      }),
    clear: () =>
      enqueue(async () => {
        if (!secure) {
          await legacy.removeItem(TOKEN);
          return;
        }
        const results = await Promise.allSettled([
          legacy.setItem(REVOKED, "1"),
          legacy.removeItem(TOKEN),
          secure.removeItem(TOKEN),
        ]);
        if (results.some((r) => r.status === "rejected"))
          throw new Error(
            "Não foi possível limpar completamente a sessão salva.",
          );
      }),
  };
}
