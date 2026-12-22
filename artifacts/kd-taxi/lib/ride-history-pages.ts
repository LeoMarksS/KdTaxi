export interface HistoryRide {
  id: string;
  createdAt: string;
}
export interface HistoryPage<T> {
  rides: T[];
  nextCursor: string | null;
  summary?: { total: number; totalValue: number };
}
export interface HistoryState<T> {
  rides: T[];
  nextCursor: string | null;
  loading: boolean;
  total: number;
  totalValue: number;
  error?: string;
  retryOlder: boolean;
}
export function createRideHistoryPager<T extends HistoryRide>(
  getSession: () => string | null,
  request: (before?: string) => Promise<HistoryPage<T>>,
  publish: (state: HistoryState<T>) => void,
) {
  const empty = (): HistoryState<T> => ({
    rides: [],
    nextCursor: null,
    loading: false,
    total: 0,
    totalValue: 0,
    retryOlder: false,
  });
  let state = empty();
  let generation = 0;
  return {
    reset() {
      generation++;
      state = empty();
      publish(state);
    },
    async load(older = false) {
      const session = getSession();
      if (!session || (older && (state.loading || !state.nextCursor))) return;
      const current = ++generation;
      const before = older ? state.nextCursor! : undefined;
      state = { ...state, loading: true, error: undefined, retryOlder: older };
      publish(state);
      try {
        const page = await request(before);
        if (getSession() !== session || current !== generation) return;
        const byId = new Map((older ? state.rides : []).map((r) => [r.id, r]));
        for (const ride of page.rides) byId.set(ride.id, ride);
        // Each server page is already ordered with full timestamp precision.
        state = {
          ...state,
          rides: Array.from(byId.values()),
          nextCursor: page.nextCursor,
          total: page.summary?.total ?? state.total,
          totalValue: page.summary?.totalValue ?? state.totalValue,
          loading: false,
          error: undefined,
        };
      } catch {
        if (getSession() !== session || current !== generation) return;
        state = {
          ...state,
          loading: false,
          error: "Não foi possível carregar as corridas. Tente novamente.",
        };
      }
      publish(state);
    },
  };
}
