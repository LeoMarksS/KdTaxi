import * as Location from "expo-location";
import type { PickupLocation } from "@/lib/pickup-location";
import { sessionStorage } from "@/lib/session-storage";
import { createRideHistoryPager, type HistoryState } from "@/lib/ride-history-pages";
import { mergeChatMessages, compareChatMessages } from "@/lib/chat-history";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io, Socket } from "socket.io-client";

import { registerForPushNotifications, scheduleLocalNotification, clearPresentedNotifications } from "@/lib/notifications";

export type UserMode = "client" | "driver" | "admin" | null;

export interface User {
  id: string;
  name: string;
  phone: string;
  mode: UserMode;
  vehicleType?: VehicleType;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleColor?: string;
  vehiclePlate?: string;
  approvalStatus?: "pending" | "approved" | "rejected";
  photo?: string;
  rating?: number;
  rideCount?: number;
  active?: boolean;
  isOnline?: boolean;
}

const MAX_CACHED_USER_PHOTO_CHARS = 32 * 1024;

function getPersistedUser(user: User): User {
  const compactUser: User = {
    id: user.id,
    name: user.name,
    phone: user.phone,
    mode: user.mode,
  };
  if (user.vehicleType) compactUser.vehicleType = user.vehicleType;
  if (user.approvalStatus) compactUser.approvalStatus = user.approvalStatus;
  if (user.photo && user.photo.length <= MAX_CACHED_USER_PHOTO_CHARS) {
    compactUser.photo = user.photo;
  }
  if (user.rating !== undefined) compactUser.rating = user.rating;
  if (user.rideCount !== undefined) compactUser.rideCount = user.rideCount;
  return compactUser;
}

export type RideStatus = "waiting" | "accepted" | "in_progress" | "finished" | "cancelled";
export type VehicleType = "car" | "motorcycle";
export interface DriverVehicleDetails {
  vehicleType: VehicleType;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleColor: string;
  vehiclePlate: string;
}

export interface Ride {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone?: string;
  clientPhoto?: string;
  clientAvgRating?: number;
  clientRideCount?: number;
  driverId?: string;
  driverName?: string;
  driverPhoto?: string;
  driverAvgRating?: number;
  driverRideCount?: number;
  driverVehicleBrand?: string;
  driverVehicleModel?: string;
  driverVehicleColor?: string;
  driverVehiclePlate?: string;
  origin: string;
  destination: string;
  vehicleType?: VehicleType;
  price?: number;
  payment?: "pix" | "dinheiro";
  status: RideStatus;
  clientRating?: number;
  driverRating?: number;
  createdAt: string;
  acceptedAt?: string;
  finishedAt?: string;
}

export interface ChatMessage {
  id: string;
  rideId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  timestamp: string;
}

export interface PriceRule {
  id: string;
  destination: string;
  carPrice: number | null;
  motorcyclePrice: number | null;
  isLocal?: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalClients: number;
  totalDrivers: number;
  onlineDrivers: number;
  onlineCarDrivers: number;
  onlineMotorcycleDrivers: number;
  totalRides: number;
  finishedRides: number;
  cancelledRides: number;
  activeRides: number;
  totalRevenue: number;
  todayRides: number;
  todayRevenue: number;
  avgRating: number;
}

interface AppContextValue {
  isSessionReady: boolean;
  user: User | null;
  setUser: (user: User | null) => void;
  updateProfile: (name: string, photo?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateDriverVehicle: (details: DriverVehicleDetails) => Promise<{ ok: boolean; error?: string }>;
  isDriverOnline: boolean;
  setDriverOnline: (online: boolean) => void;
  // Clients use activeRide (single); drivers use activeRides (multiple)
  activeRide: Ride | null;
  setActiveRide: (ride: Ride | null) => void;
  activeRides: Ride[];
  pendingRides: Ride[];
  chatMessagesByRide: Record<string, ChatMessage[]>;
  sendChatMessage: (text: string, rideId: string) => void;
  unreadChatCount: number;
  unreadByRide: Record<string, number>;
  markChatRead: (rideId: string) => void;
  fetchChatHistory: (rideId: string, older?: boolean) => Promise<void>;
  chatPageStateByRide: Record<string, { hasMore: boolean; loading: boolean; error?: string; retryOlder?: boolean }>;
  socket: Socket | null;
  requestRide: (origin: string, destination: string, payment: "pix" | "dinheiro", vehicleType?: VehicleType, expectedPrice?: number, pickup?: PickupLocation) => Promise<Ride | null>;
  acceptRide: (rideId: string) => Promise<void>;
  declineRide: (rideId: string) => void;
  startRide: (rideId: string) => Promise<boolean>;
  finishRide: (rideId: string) => Promise<boolean>;
  cancelRide: (rideId: string) => Promise<boolean>;
  rateRide: (rideId: string, rating: number) => Promise<void>;
  cancelSoundAlerts: () => void;
  logout: () => void;
  allRides: Ride[];
  allUsers: User[];
  pricing: PriceRule[];
  myRides: Ride[];
  fetchMyRides: (older?: boolean) => Promise<void>;
  myRidesPage: Omit<HistoryState<Ride>, "rides">;
  adminStats: AdminStats | null;
  refreshAdminData: () => Promise<void>;
  refreshAdminStats: () => Promise<void>;
  refreshPricing: () => Promise<void>;
  setPricingRule: (destination: string, carPrice: number | null, motorcyclePrice: number | null, isLocal?: boolean) => Promise<void>;
  deletePricingRule: (id: string) => Promise<void>;
  lookupPrice: (destination: string, vehicleType: VehicleType) => Promise<{ price: number; isLocal: boolean; farePeriod?: "day" | "night" } | null>;
  finishedRideToRate: Ride | null;
  clearFinishedRideToRate: () => void;
  // Admin operations
  adminUpdateUser: (id: string, data: { name?: string; phone?: string; mode?: string; active?: boolean; password?: string }) => Promise<boolean>;
  adminDeleteUser: (id: string) => Promise<boolean>;
  adminClearRides: () => Promise<boolean>;
  // Chat open state — pass rideId so only that ride's unread count is cleared
  setChatOpen: (open: boolean, rideId?: string) => void;
  // Auth
  token: string | null;
  login: (phone: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (
    name: string,
    phone: string,
    password: string,
    mode: "client" | "driver",
    photo?: string,
    vehicleType?: VehicleType,
    vehicleDetails?: Omit<DriverVehicleDetails, "vehicleType">,
  ) => Promise<{ ok: boolean; error?: string }>;
}

const AppContext = createContext<AppContextValue | null>(null);
export const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}/api`;

function chatReadKey(userId: string, rideId: string) {
  return `kd_chat_read:${userId}:${rideId}`;
}

// Use the same bundled ride alert in the preview and native app.
async function playRideRequestSound() {
  try {
    const { createAudioPlayer, setAudioModeAsync } = await import("expo-audio");
    await setAudioModeAsync({ playsInSilentMode: true });
    const player = createAudioPlayer(require("../assets/sounds/ride_alert.wav"));
    player.volume = 1;
    player.play();
    setTimeout(() => player.remove(), 7000);
  } catch {}
}

function matchesDriverVehicle(user: User, ride: Ride): boolean {
  return (user.vehicleType ?? "car") === (ride.vehicleType ?? "car");
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const [isDriverOnline, setDriverOnlineState] = useState(false);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [activeRides, setActiveRides] = useState<Ride[]>([]);
  const [pendingRides, setPendingRides] = useState<Ride[]>([]);
  const [chatMessagesByRide, setChatMessagesByRide] = useState<Record<string, ChatMessage[]>>({});
  const [chatPageStateByRide, setChatPageStateByRide] = useState<Record<string, { hasMore: boolean; loading: boolean; error?: string; retryOlder?: boolean }>>({});
  const chatNextCursorRef = useRef<Record<string, string | null>>({});
  const chatRequestsRef = useRef(new Set<string>());
  const [unreadByRide, setUnreadByRide] = useState<Record<string, number>>({});
  const [allRides, setAllRides] = useState<Ride[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [pricing, setPricing] = useState<PriceRule[]>([]);
  const [myRides, setMyRides] = useState<Ride[]>([]);
  const [myRidesPage, setMyRidesPage] = useState<Omit<HistoryState<Ride>, 'rides'>>({ nextCursor: null, loading: false, total: 0, totalValue: 0, retryOlder: false });
  const historyPagerRef = useRef<ReturnType<typeof createRideHistoryPager<Ride>> | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [finishedRideToRate, setFinishedRideToRate] = useState<Ride | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const userRef = useRef<User | null>(null);
  const activeRideRef = useRef<Ride | null>(null);
  const activeRidesRef = useRef<Ride[]>([]);
  const isDriverOnlineRef = useRef(false);
  // Stores the rideId whose chat is currently visible (null = no chat screen open)
  const isChatOpenRef = useRef<string | null>(null);
  const chatMessagesRef = useRef<Record<string, ChatMessage[]>>({});
  const readCursorsRef = useRef<Record<string, string>>({});
  // Timeout handles for the repeating ride-alert sound (cleared on accept/decline)
  const soundTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { activeRideRef.current = activeRide; }, [activeRide]);
  useEffect(() => { activeRidesRef.current = activeRides; }, [activeRides]);
  useEffect(() => { isDriverOnlineRef.current = isDriverOnline; }, [isDriverOnline]);
  useEffect(() => { chatMessagesRef.current = chatMessagesByRide; }, [chatMessagesByRide]);

  const markReadThrough = useCallback((rideId: string, messageId: string) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    const key = chatReadKey(currentUser.id, rideId);
    readCursorsRef.current[key] = messageId;
    void AsyncStorage.setItem(key, messageId).catch(() => {});
  }, []);

  // Aguarda a recuperação completa da sessão antes de liberar a navegação.
  useEffect(() => {
    let cancelled = false;

    const restorePersistedState = async () => {
      try {
        const [storedUser, storedToken, storedOnline, storedRide] =
          await Promise.all([
            AsyncStorage.getItem("kd_user").catch(() => null),
            sessionStorage.read(),
            AsyncStorage.getItem("kd_driver_online").catch(() => null),
            AsyncStorage.getItem("kd_active_ride").catch(() => null),
          ]);

        if (cancelled) return;

        let restoredUser: User | null = null;

        if (storedUser && storedToken) {
          try {
            const parsed = JSON.parse(storedUser) as User;
            if (
              parsed &&
              typeof parsed.id === "string" &&
              parsed.id.length > 0 &&
              typeof parsed.name === "string" &&
              ["client", "driver"].includes(parsed.mode ?? "")
            ) {
              restoredUser = parsed;
            }
          } catch {
            restoredUser = null;
          }
        }

        // Usuário e token precisam existir juntos para restaurar o login.
        if (restoredUser && storedToken) {
          tokenRef.current = storedToken;
          setTokenState(storedToken);
          userRef.current = restoredUser;
          setUserState(restoredUser);
        } else {
          tokenRef.current = null;
          setTokenState(null);
          setUserState(null);
          await Promise.all([
            AsyncStorage.removeItem("kd_user").catch(() => {}),
            sessionStorage.clear().catch(() => { console.warn("Não foi possível limpar a sessão salva."); }),
          ]);
        }

        setDriverOnlineState(!!restoredUser && !!storedToken && storedOnline === "true");

        if (storedRide && restoredUser && storedToken) {
          try {
            const parsedRide = JSON.parse(storedRide) as Ride;
            setActiveRide(
              parsedRide && typeof parsedRide.id === "string"
                ? parsedRide
                : null
            );
          } catch {
            setActiveRide(null);
          }
        }
      } catch (error) {
        console.warn("Não foi possível recuperar a sessão salva.", error);
      } finally {
        if (!cancelled) setIsSessionReady(true);
      }
    };

    void restorePersistedState();

    return () => {
      cancelled = true;
    };
  }, []);

  const setToken = useCallback(async (t: string | null) => {
    if (t) {
      await sessionStorage.write(t);
      tokenRef.current = t;
      setTokenState(t);
    } else {
      tokenRef.current = null;
      setTokenState(null);
      try { await sessionStorage.clear(); }
      catch { console.warn("Não foi possível limpar completamente o login salvo."); }
    }
  }, []);

  // A late response from an old session must not log out a newly signed-in user.
  const authFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const requestToken = tokenRef.current;
    const headers = new Headers(init.headers);
    if (requestToken) headers.set("Authorization", `Bearer ${requestToken}`);
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    if (res.status === 401 && requestToken && tokenRef.current === requestToken) {
      void setToken(null);
      userRef.current = null;
      setUserState(null);
      historyPagerRef.current?.reset();
      setActiveRide(null); setActiveRides([]); setPendingRides([]);
      setChatMessagesByRide({}); setUnreadByRide({}); setDriverOnlineState(false);
      setFinishedRideToRate(null);
      void AsyncStorage.removeItem("kd_user").catch(() => {});
    }
    return res;
  }, [setToken]);

  if (!historyPagerRef.current) historyPagerRef.current = createRideHistoryPager<Ride>(
    () => userRef.current && tokenRef.current ? `${userRef.current.id}:${tokenRef.current}` : null,
    async before => {
      const id = userRef.current!.id;
      const query = before ? `?before=${encodeURIComponent(before)}` : '';
      const res = await authFetch(`/users/${encodeURIComponent(id)}/rides/page${query}`);
      if (!res.ok) throw new Error('history_request_failed');
      return res.json();
    },
    ({ rides, ...state }) => { setMyRides(rides); setMyRidesPage(state); },
  );
  const fetchMyRides = useCallback(async (older = false) => { await historyPagerRef.current!.load(older); }, []);

  // Persist active ride
  useEffect(() => {
    if (activeRide) {
      AsyncStorage.setItem("kd_active_ride", JSON.stringify(activeRide));
    } else {
      AsyncStorage.removeItem("kd_active_ride");
    }
  }, [activeRide]);

  const setUser = useCallback((u: User | null) => {
    userRef.current = u;
    setUserState(u);
    if (u) {
      void AsyncStorage.setItem("kd_user", JSON.stringify(getPersistedUser(u))).catch((error: unknown) => {
        console.warn("KD TAXI could not save the compact user cache; the profile can be refreshed from the server.", error);
        void AsyncStorage.removeItem("kd_user").catch(() => {});
      });
    } else {
      void AsyncStorage.removeItem("kd_user").catch(() => {});
    }
  }, []);

  // Refresh approval and profile details on login and when the app returns.
  // Keep large photos in memory rather than AsyncStorage.
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !token) return;
    let cancelled = false;
    const refreshUser = () => {
      void authFetch(`/users/${userId}`)
        .then(async (response) => {
          if (!response.ok || cancelled) return;
          const refreshedUser = await response.json() as User;
          if (!cancelled) setUser(refreshedUser);
        })
        .catch(() => {});
    };
    refreshUser();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshUser();
    });
    return () => { cancelled = true; subscription.remove(); };
  }, [user?.id, token, authFetch, setUser]);

  useEffect(() => {
    if (!isDriverOnline || user?.mode !== "driver" || user.approvalStatus !== "approved" || !token) return;
    let cancelled = false;
    let lastSent = 0;
    let watch: Location.LocationSubscription | undefined;

    let checking = false;
    const updateTracking = async () => {
      if (checking || cancelled || AppState.currentState !== "active") return;
      checking = true;
      try {
        const response = await authFetch("/driver/location");
        const enabled = response.ok && (await response.json()).enabled === true;
        if (!enabled || cancelled) {
          watch?.remove();
          watch = undefined;
          return;
        }
        if (watch) return;
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted || cancelled) return;
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 25_000, distanceInterval: 0 },
          ({ coords, timestamp }) => {
            const now = Date.now();
            if (cancelled || !isDriverOnlineRef.current || tokenRef.current !== token ||
                now - timestamp > 60_000 || now - lastSent < 20_000) return;
            lastSent = now;
            void authFetch("/driver/location", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ latitude: coords.latitude, longitude: coords.longitude }),
            }).then(res => { if (!res.ok) lastSent = 0; }).catch(() => { lastSent = 0; });
          },
        );
        if (cancelled) subscription.remove();
        else watch = subscription;
      } catch {
        // Drivers without current positions can still receive the expanded offer.
      } finally {
        checking = false;
      }
    };
    void updateTracking();
    const appState = AppState.addEventListener("change", state => {
      if (state === "active") void updateTracking();
    });
    const timer = setInterval(() => void updateTracking(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      appState.remove();
      watch?.remove();
    };
  }, [authFetch, isDriverOnline, token, user?.mode, user?.approvalStatus]);

  const setDriverOnline = useCallback((online: boolean) => {
    if (online && userRef.current?.approvalStatus &&
        userRef.current.approvalStatus !== "approved") return;
    isDriverOnlineRef.current = online;
    setDriverOnlineState(online);
    AsyncStorage.setItem("kd_driver_online", online ? "true" : "false");
    // Sync online/offline status to server so admin dashboard reflects reality
    const uid = userRef.current?.id;
    if (!uid) return;
    void authFetch(`/users/${uid}/availability`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ online }),
    }).then(async res => {
      if (!res.ok) throw new Error("availability_failed");
      if (!online || !isDriverOnlineRef.current || userRef.current?.id !== uid) return;
      const response = await authFetch("/rides?scope=active").catch(() => null);
      if (!response?.ok) return;
      const allRides: Ride[] = await response.json();
      const currentUser = userRef.current;
      if (!isDriverOnlineRef.current || currentUser?.id !== uid || currentUser.mode !== "driver") return;
      setPendingRides(allRides.filter(ride =>
        ride.status === "waiting" && matchesDriverVehicle(currentUser, ride)));
    }).catch(() => {
      if (userRef.current?.id !== uid || isDriverOnlineRef.current !== online) return;
      isDriverOnlineRef.current = false;
      setDriverOnlineState(false);
      void AsyncStorage.setItem("kd_driver_online", "false").catch(() => {});
    });
  }, [authFetch]);

  const updateDriverVehicle = useCallback(async (details: DriverVehicleDetails) => {
    const uid = userRef.current?.id;
    if (!uid) return { ok: false, error: "Entre na sua conta novamente." };
    try {
      const res = await authFetch(`/users/${uid}/vehicle`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(details),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? "Não foi possível salvar o veículo." };
      setUser(data as User);
      setDriverOnlineState(false);
      void AsyncStorage.setItem("kd_driver_online", "false");
      return { ok: true };
    } catch {
      return { ok: false, error: "Sem conexão com o servidor." };
    }
  }, [authFetch, setUser]);

  const updateProfile = useCallback(async (name: string, photo?: string) => {
    if (!user) return;
    const updated: User = { ...user, name, photo: photo ?? user.photo };
    setUser(updated);
    try {
      await authFetch(`/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, photo: photo ?? user.photo }),
      });
    } catch {}
  }, [user, setUser, authFetch]);

  const changePassword = useCallback(async (
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await authFetch("/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error ?? "Não foi possível alterar a senha." };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: "Sem conexão com o servidor." };
    }
  }, [authFetch]);

  const login = useCallback(async (phone: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error ?? "Credenciais inválidas" };
      if (data.user?.mode === "admin") {
        return { ok: false, error: "A administração está disponível no painel web do KD TAXI." };
      }
      try { await setToken(data.token); }
      catch { return { ok: false, error: "Não foi possível proteger o login neste aparelho. Tente entrar novamente." }; }
      setUser(data.user as User);
      return { ok: true };
    } catch {
      return { ok: false, error: "Sem conexão com o servidor." };
    }
  }, [setUser, setToken]);

  const register = useCallback(async (
    name: string,
    phone: string,
    password: string,
    mode: "client" | "driver",
    photo?: string,
    vehicleType?: VehicleType,
    vehicleDetails?: Omit<DriverVehicleDetails, "vehicleType">,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, password, mode, photo, vehicleType, ...vehicleDetails }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error ?? "Erro ao criar conta." };
      try { await setToken(data.token); }
      catch { return { ok: false, error: "Conta criada, mas não foi possível salvar o login protegido. Entre com seu telefone e senha." }; }
      setUser(data.user as User);
      return { ok: true };
    } catch {
      return { ok: false, error: "Sem conexão com o servidor." };
    }
  }, [setUser, setToken]);

  // Remove previously delivered alerts on launch/return, even while offline or logged out.
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (AppState.currentState === "active") void clearPresentedNotifications();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void clearPresentedNotifications();
    });
    return () => subscription.remove();
  }, []);

  // Register push at login and retry when the app returns to foreground.
  useEffect(() => {
    if (!user?.id || !token || Platform.OS === "web") return;
    let cancelled = false;
    let running = false;

    const registerDevice = async () => {
      if (running || cancelled) return;
      running = true;
      try {
        const pushToken = await registerForPushNotifications();
        if (!pushToken || cancelled) return;
        const res = await authFetch(`/users/${user.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pushToken }),
        });
        if (!res.ok) {
          console.warn("[push] O servidor não confirmou o registro do aparelho.");
        }
      } catch {
        console.warn("[push] Falha de conexão ao salvar o registro do aparelho.");
      } finally {
        running = false;
      }
    };

    void registerDevice();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void registerDevice();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [user?.id, token, authFetch]);

  // Restaura a disponibilidade se a preferência local carregar depois do socket.
  useEffect(() => {
    if (!user || user.mode !== "driver" || !token || !isDriverOnline) return;
    if (!socketRef.current?.connected) return;

    authFetch(`/users/${user.id}/availability`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ online: true }),
    }).catch(() => {});
  }, [user?.id, user?.mode, token, isDriverOnline, authFetch]);

  const fetchChatHistory = useCallback(async (rideId: string, older = false) => {
    const me = userRef.current;
    const sessionToken = tokenRef.current;
    if (!me || !sessionToken) return;
    const requestKey = `${sessionToken}:${rideId}`;
    const before = older ? chatNextCursorRef.current[rideId] : undefined;
    if (chatRequestsRef.current.has(requestKey) || (older && !before)) return;
    chatRequestsRef.current.add(requestKey);
    setChatPageStateByRide(prev => ({ ...prev, [rideId]: { ...prev[rideId], hasMore: !!chatNextCursorRef.current[rideId], loading: true, error: undefined } }));
    try {
      const key = chatReadKey(me.id, rideId);
      const readId = readCursorsRef.current[key] ?? await AsyncStorage.getItem(key);
      if (readId) readCursorsRef.current[key] = readId;
      const query = new URLSearchParams();
      if (before) query.set('before', before);
      if (!older && readId) query.set('readId', readId);
      const res = await authFetch(`/rides/${encodeURIComponent(rideId)}/chat/page?${query}`);
      if (!res.ok) throw new Error('CHAT_LOAD_FAILED');
      const data: { messages: ChatMessage[]; nextCursor: string | null; unreadCount?: number } = await res.json();
      if (userRef.current?.id !== me.id || tokenRef.current !== sessionToken) return;
      const existing = chatMessagesRef.current[rideId] ?? [];
      const merged = mergeChatMessages(existing, data.messages);
      chatMessagesRef.current[rideId] = merged;
      setChatMessagesByRide(prev => ({ ...prev, [rideId]: mergeChatMessages(prev[rideId] ?? [], data.messages) }));
      chatNextCursorRef.current[rideId] = data.nextCursor;
      setChatPageStateByRide(prev => ({ ...prev, [rideId]: { hasMore: !!data.nextCursor, loading: false } }));
      if (!older) {
        if (isChatOpenRef.current === rideId) {
          const latest = merged.at(-1);
          if (latest) markReadThrough(rideId, latest.id);
          setUnreadByRide(prev => ({ ...prev, [rideId]: 0 }));
        } else if ((readCursorsRef.current[key] ?? null) === (readId ?? null)) {
          const newest = data.messages.at(-1);
          const arriving = existing.filter(m => m.senderId !== me.id && (!newest || compareChatMessages(m, newest) > 0)).length;
          setUnreadByRide(prev => ({ ...prev, [rideId]: (data.unreadCount ?? 0) + arriving }));
        }
      }
    } catch {
      if (userRef.current?.id === me.id && tokenRef.current === sessionToken) setChatPageStateByRide(prev => ({ ...prev, [rideId]: { hasMore: !!chatNextCursorRef.current[rideId], loading: false, retryOlder: older, error: 'Não foi possível carregar as mensagens. Tente novamente.' } }));
    } finally { chatRequestsRef.current.delete(requestKey); }
  }, [authFetch, markReadThrough]);

  // Socket connection
  useEffect(() => {
    if (!user || !token) return;

    const socket = io(`https://${process.env.EXPO_PUBLIC_DOMAIN}`, {
      path: "/api/socket.io",
      transports: ["polling", "websocket"],
      // Identity is verified server-side from this token, never trusted
      // from client-supplied fields, and doubles as socket auth.
      auth: { token },
    });
    socketRef.current = socket;

    // Reconnects happen constantly on mobile (backgrounding, network
    // switches, weak signal). Any event that fired while disconnected is
    // otherwise lost forever, so reconcile state from the server whenever a
    // connection (re)establishes rather than relying purely on push events.
    const reconcile = async () => {
      const me = userRef.current;
      if (!me) return;
      try {
        if (me.mode === "driver") {
          await authFetch(`/users/${me.id}/availability`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ online: isDriverOnlineRef.current }),
          });
        }

        const previousRideId = activeRideRef.current?.id;
        const currentQuery = previousRideId ? `&currentRideId=${encodeURIComponent(previousRideId)}` : '';
        const res = await authFetch(`/rides?scope=active${currentQuery}`);
        if (!res.ok) return;
        const all: Ride[] = await res.json();

        if (me.mode === "driver") {
          // Restore waiting rides visible to all drivers
          setPendingRides(all.filter((r) => r.status === "waiting" && matchesDriverVehicle(me, r)));
          // Restore this driver's own in-progress rides so re-logging
          // after a logout never loses contact with an active client.
          const myActive = all.filter(
            (r) => r.driverId === me.id &&
              (r.status === "accepted" || r.status === "in_progress")
          );
          setActiveRides(myActive);
        } else if (me.mode === "client") {
          // Server is the source of truth for the client's active ride.
          // This covers both reconnects and re-logins after logout.
          const myRide = all.find(
            (r) => r.clientId === me.id &&
              (r.status === "waiting" || r.status === "accepted" || r.status === "in_progress")
          );
          if (myRide) {
            setActiveRide(myRide);
          } else {
            const current = activeRideRef.current;
            if (current) {
              const fresh = all.find((r) => r.id === current.id);
              if (fresh && (fresh.status === "finished" || fresh.status === "cancelled")) {
                setActiveRide(null);
              }
            }
          }
        }

        const chatRides = all.filter((r) =>
          (r.status === "accepted" || r.status === "in_progress") &&
          (r.clientId === me.id || r.driverId === me.id)
        );
        await Promise.all(chatRides.map(ride => fetchChatHistory(ride.id)));
      } catch {}
    };

    const reportAppState = (state?: string | null) => {
      socket.emit("app_state", state ?? AppState.currentState ?? "unknown");
    };
    const onConnect = () => {
      reportAppState();
      void reconcile();
    };
    socket.on("connect", onConnect);
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      reportAppState(state);
      if (state === "active" && socket.connected) void reconcile();
    });

    socket.on("nova_corrida", (ride: Ride) => {
      const currentUser = userRef.current;
      if (currentUser?.mode === "driver" && matchesDriverVehicle(currentUser, ride)) {
        setPendingRides((prev) => {
          const exists = prev.find((r) => r.id === ride.id);
          if (exists) return prev;
          return [ride, ...prev];
        });
        // Only play sound and notify when driver is online.
        // Sound repeats up to 3 times (every 4 s) — timers are cancelled
        // automatically when the driver accepts or declines the ride.
        if (isDriverOnlineRef.current) {
          let plays = 0;
          const schedulePlay = () => {
            playRideRequestSound();
            plays++;
            if (plays < 3) {
              const t = setTimeout(schedulePlay, 4000);
              soundTimersRef.current.push(t);
            }
          };
          schedulePlay();
          scheduleLocalNotification(
            "Nova corrida!",
            `${ride.clientName}: ${ride.origin} → ${ride.destination} · ${ride.vehicleType === "motorcycle" ? "KD MOTO" : "KD CARRO"}`,
          );
        }
      }
    });

    socket.on("corrida_aceita", (ride: Ride) => {
      const me = userRef.current;
      if (me?.mode === "driver" && me?.id === ride.driverId) {
        // Driver who accepted: add to their active rides list (they may run
        // multiple rides simultaneously — each one stays until finished).
        setActiveRides((prev) => {
          if (prev.some((r) => r.id === ride.id)) return prev;
          return [...prev, ride];
        });
      } else if (me?.id === ride.clientId) {
        // Client whose ride was accepted: set their single active ride.
        setActiveRide(ride);
        scheduleLocalNotification("Corrida aceita", `${ride.driverName} aceitou sua solicitação.`);
      }
      // All drivers: remove from pending list regardless of who accepted
      if (me?.mode === "driver") {
        setPendingRides((prev) => prev.filter((r) => r.id !== ride.id));
      }
    });

    socket.on("corrida_indisponivel", (rideId: string) => {
      if (userRef.current?.mode === "driver") {
        setPendingRides((prev) => prev.filter((r) => r.id !== rideId));
      }
    });

    socket.on("corrida_iniciada", (ride: Ride) => {
      const me = userRef.current;
      if (me?.mode === "driver" && me.id === ride.driverId) {
        setActiveRides((prev) => {
          const exists = prev.some((r) => r.id === ride.id);
          return exists ? prev.map((r) => r.id === ride.id ? ride : r) : [...prev, ride];
        });
      } else if (me?.id === ride.clientId) {
        setActiveRide(ride);
        scheduleLocalNotification("Corrida iniciada!", "Sua corrida está em andamento");
      }
    });

    socket.on("corrida_finalizada", (ride: Ride) => {
      const me = userRef.current;
      if (me?.mode === "driver" && me?.id === ride.driverId) {
        setActiveRides((prev) => prev.filter((r) => r.id !== ride.id));
        void fetchMyRides();
        setFinishedRideToRate(ride);
        scheduleLocalNotification("Corrida finalizada!", "Avalie sua experiência");
      } else if (me?.id === ride.clientId) {
        setActiveRide(null);
        setFinishedRideToRate(ride);
        void fetchMyRides();
        scheduleLocalNotification("Corrida finalizada!", "Avalie sua experiência");
      }
    });

    socket.on("corrida_cancelada", (rideId: string) => {
      const me = userRef.current;
      if (me?.mode === "driver") {
        setPendingRides((prev) => prev.filter((r) => r.id !== rideId));
        setActiveRides((prev) => prev.filter((r) => r.id !== rideId));
      }
      setActiveRide((prev) => (prev?.id === rideId ? null : prev));
    });

    socket.on("mensagem_chat", (msg: ChatMessage) => {
      // Keep the ref current even when an HTTP page and a socket event arrive together.
      const existing = chatMessagesRef.current[msg.rideId] ?? [];
      if (existing.some(m => m.id === msg.id)) return;
      chatMessagesRef.current[msg.rideId] = mergeChatMessages(existing, [msg]);
      setChatMessagesByRide(prev => ({ ...prev, [msg.rideId]: mergeChatMessages(prev[msg.rideId] ?? [], [msg]) }));
      if (msg.senderId !== userRef.current?.id) {
        // Only increment and notify when the relevant chat screen is not open
        if (isChatOpenRef.current !== msg.rideId) {
          setUnreadByRide((prev) => ({ ...prev, [msg.rideId]: (prev[msg.rideId] ?? 0) + 1 }));
          scheduleLocalNotification(`Mensagem de ${msg.senderName}`, msg.text, "chat");
        } else {
          markReadThrough(msg.rideId, msg.id);
        }
      } else if (isChatOpenRef.current === msg.rideId) {
        markReadThrough(msg.rideId, msg.id);
      }
    });

    return () => {
      appStateSubscription.remove();
      socket.off("connect", onConnect);
      socket.disconnect();
      socketRef.current = null;
      // Cancel any pending sound repeat timers when connection is torn down
      soundTimersRef.current.forEach(clearTimeout);
      soundTimersRef.current = [];
    };
  }, [user, token, authFetch, markReadThrough, fetchChatHistory, fetchMyRides]);

  const requestRide = useCallback(async (
    origin: string,
    destination: string,
    payment: "pix" | "dinheiro",
    vehicleType: VehicleType = "car",
    expectedPrice?: number,
    pickup?: PickupLocation,
  ): Promise<Ride | null> => {
    if (!user) return null;
    const res = await authFetch(`/request-ride`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: user.id, clientName: user.name, clientPhone: user.phone,
         clientPhoto: user.photo, origin, destination, payment, vehicleType, expectedPrice, pickup,
      }),
    });
    if (!res.ok) return null;
    const ride: Ride = await res.json();
    setActiveRide(ride);
    return ride;
  }, [user, authFetch]);

  const acceptRide = useCallback(async (rideId: string) => {
    if (!user) return;
    // Cancel any pending sound repeats — driver is actively responding
    soundTimersRef.current.forEach(clearTimeout);
    soundTimersRef.current = [];
    const res = await authFetch(`/accept-ride`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rideId, driverId: user.id, driverName: user.name, driverPhoto: user.photo }),
    });
    if (res.ok) {
      const ride: Ride = await res.json();
      // Add to driver's active rides (socket event also does this, but we
      // handle it here too so the UI responds immediately without waiting
      // for the round-trip echo).
      setActiveRides((prev) => (prev.some((r) => r.id === ride.id) ? prev : [...prev, ride]));
      setPendingRides((prev) => prev.filter((r) => r.id !== rideId));
    }
  }, [user, authFetch]);

  const cancelSoundAlerts = useCallback(() => {
    soundTimersRef.current.forEach(clearTimeout);
    soundTimersRef.current = [];
  }, []);

  const declineRide = useCallback((rideId: string) => {
    // Cancel pending sound repeats when driver declines
    soundTimersRef.current.forEach(clearTimeout);
    soundTimersRef.current = [];
    setPendingRides((prev) => prev.filter((r) => r.id !== rideId));
  }, []);

  const startRide = useCallback(async (rideId: string): Promise<boolean> => {
    try {
      const res = await authFetch(`/start-ride`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId }),
      });
      if (!res.ok) return false;
      const ride: Ride = await res.json();
      setActiveRides((prev) => prev.map((r) => r.id === rideId ? ride : r));
      setActiveRide((prev) => prev?.id === rideId ? ride : prev);
      return true;
    } catch {
      return false;
    }
  }, [authFetch]);

  const finishRide = useCallback(async (rideId: string): Promise<boolean> => {
    try {
      const res = await authFetch(`/finish-ride`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId }),
      });
      if (!res.ok) return false;
      const ride: Ride = await res.json();
      setActiveRide(null);
      setActiveRides((prev) => prev.filter((r) => r.id !== rideId));
      setFinishedRideToRate(ride);
      void fetchMyRides();
      setChatMessagesByRide((prev) => { const next = { ...prev }; delete next[rideId]; return next; });
      return true;
    } catch {
      return false;
    }
  }, [authFetch, fetchMyRides]);

  const cancelRide = useCallback(async (rideId: string): Promise<boolean> => {
    try {
      const res = await authFetch(`/cancel-ride`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rideId }),
      });
      if (!res.ok) return false;
      setActiveRide((prev) => prev?.id === rideId ? null : prev);
      setActiveRides((prev) => prev.filter((r) => r.id !== rideId));
      setChatMessagesByRide((prev) => { const next = { ...prev }; delete next[rideId]; return next; });
      return true;
    } catch {
      return false;
    }
  }, [authFetch]);

  const rateRide = useCallback(async (rideId: string, rating: number) => {
    if (!user) return;
    await authFetch(`/rides/${rideId}/rate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raterMode: user.mode, rating }),
    });
    setFinishedRideToRate(null);
  }, [user, authFetch]);

  const sendChatMessage = useCallback((text: string, rideId: string) => {
    if (!user || !socketRef.current) return;
    socketRef.current.emit("mensagem_chat", { rideId, text });
  }, [user]);

  const markChatRead = useCallback((rideId: string) => {
    setUnreadByRide((prev) => ({ ...prev, [rideId]: 0 }));
    const latest = chatMessagesRef.current[rideId]?.at(-1);
    if (latest) markReadThrough(rideId, latest.id);
  }, [markReadThrough]);


  const logout = useCallback(() => {
    void clearPresentedNotifications();
    if (tokenRef.current) {
      authFetch(`/logout`, { method: "POST" }).catch(() => {});
    }
    setUser(null);
    void setToken(null);
    historyPagerRef.current?.reset();
    setActiveRide(null);
    setActiveRides([]);
    setPendingRides([]);
    setChatMessagesByRide({});
    chatMessagesRef.current = {};
    chatNextCursorRef.current = {};
    setChatPageStateByRide({});
    setUnreadByRide({});
    readCursorsRef.current = {};
    setMyRides([]);
    setFinishedRideToRate(null);
    setDriverOnlineState(false);
    setAdminStats(null);
    soundTimersRef.current.forEach(clearTimeout);
    soundTimersRef.current = [];
    AsyncStorage.multiRemove(["kd_driver_online", "kd_active_ride"]);
  }, [setUser, setToken, authFetch]);

  const refreshAdminData = useCallback(async () => {
    const [ridesRes, usersRes] = await Promise.all([
      authFetch(`/rides`),
      authFetch(`/users`),
    ]);
    if (ridesRes.ok) setAllRides(await ridesRes.json());
    if (usersRes.ok) setAllUsers(await usersRes.json());
  }, [authFetch]);

  const refreshAdminStats = useCallback(async () => {
    try {
      const res = await authFetch(`/admin/stats`);
      if (res.ok) setAdminStats(await res.json());
    } catch {}
  }, [authFetch]);

  const refreshPricing = useCallback(async () => {
    const res = await authFetch(`/pricing`);
    if (res.ok) setPricing(await res.json());
  }, [authFetch]);

  const setPricingRule = useCallback(async (
    destination: string,
    carPrice: number | null,
    motorcyclePrice: number | null,
    isLocal?: boolean,
  ) => {
    const res = await authFetch(`/pricing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination, carPrice, motorcyclePrice, isLocal }),
    });
    if (!res.ok) throw new Error("Não foi possível salvar as tarifas.");
    await refreshPricing();
  }, [refreshPricing, authFetch]);

  const deletePricingRule = useCallback(async (id: string) => {
    await authFetch(`/pricing/${id}`, { method: "DELETE" });
    await refreshPricing();
  }, [refreshPricing, authFetch]);

  const lookupPrice = useCallback(async (
    destination: string,
    vehicleType: VehicleType,
  ): Promise<{ price: number; isLocal: boolean; farePeriod?: "day" | "night" } | null> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const query = new URLSearchParams({
        destination,
        vehicleType,
      });
      const res = await authFetch(`/pricing/lookup?${query.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) return null;

      const data = await res.json();
      if (typeof data.price === "number" && Number.isFinite(data.price) && data.price >= 0) {
        return { price: data.price, isLocal: data.isLocal ?? false, farePeriod: data.farePeriod };
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }, [authFetch]);

  const adminUpdateUser = useCallback(async (id: string, data: {
    name?: string; phone?: string; mode?: string; active?: boolean; password?: string;
  }): Promise<boolean> => {
    try {
      const res = await authFetch(`/admin/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const updated = await res.json();
        setAllUsers((prev) => prev.map((u) => u.id === id ? { ...u, ...updated } : u));
        return true;
      }
    } catch {}
    return false;
  }, [authFetch]);

  const adminDeleteUser = useCallback(async (id: string): Promise<boolean> => {
    try {
      const res = await authFetch(`/admin/users/${id}`, { method: "DELETE" });
      if (res.ok) {
        setAllUsers((prev) => prev.filter((u) => u.id !== id));
        return true;
      }
    } catch {}
    return false;
  }, [authFetch]);

  const adminClearRides = useCallback(async (): Promise<boolean> => {
    try {
      const res = await authFetch(`/admin/rides`, { method: "DELETE" });
      if (res.ok) {
        setAllRides([]);
        return true;
      }
    } catch {}
    return false;
  }, [authFetch]);

  const setChatOpen = useCallback((open: boolean, rideId?: string) => {
    isChatOpenRef.current = open ? (rideId ?? null) : null;
    if (open && rideId) {
      setUnreadByRide((prev) => ({ ...prev, [rideId]: 0 }));
    }
  }, []);

  const unreadChatCount = Object.values(unreadByRide).reduce((a, b) => a + b, 0);

  return (
    <AppContext.Provider value={{
      isSessionReady,
      user, setUser, updateProfile, changePassword, updateDriverVehicle,
      isDriverOnline, setDriverOnline,
      activeRide, setActiveRide, activeRides,
      pendingRides, chatMessagesByRide, sendChatMessage,
      unreadChatCount, unreadByRide, markChatRead, fetchChatHistory, chatPageStateByRide,
      socket: socketRef.current,
      requestRide, acceptRide, declineRide, startRide, finishRide, cancelRide, rateRide, cancelSoundAlerts,
      logout, allRides, allUsers, pricing,
      myRides, fetchMyRides, myRidesPage,
      adminStats, refreshAdminData, refreshAdminStats, refreshPricing,
      setPricingRule, deletePricingRule, lookupPrice,
      finishedRideToRate, clearFinishedRideToRate: () => setFinishedRideToRate(null),
      adminUpdateUser, adminDeleteUser, adminClearRides,
      setChatOpen,
      token, login, register,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
