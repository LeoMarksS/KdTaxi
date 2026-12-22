import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert, FlatList, Platform, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import Animated, {
  useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import { UserAvatar } from "@/components/UserAvatar";
import { RatingModal } from "@/components/RatingModal";
import type { Ride } from "@/context/AppContext";

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Feather
          key={s}
          name="star"
          size={size}
          color={s <= Math.round(rating) ? colors.primary : colors.border}
        />
      ))}
    </View>
  );
}

function RideCard({ ride, onAccept, onDecline, compact }: {
  ride: Ride; onAccept: () => void; onDecline: () => void; compact?: boolean;
}) {
  const colors = useColors();
  const slideIn = useSharedValue(compact ? 0 : -60);

  useEffect(() => {
    if (!compact) slideIn.value = withSpring(0, { damping: 14, stiffness: 120 });
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: slideIn.value }],
    opacity: compact ? 1 : (slideIn.value === -60 ? 0 : 1),
  }));

  const s = StyleSheet.create({
    card: {
      backgroundColor: colors.card, borderRadius: colors.radius,
      padding: compact ? 12 : 18, marginBottom: 10, borderWidth: 1,
      borderColor: colors.border, opacity: compact ? 0.75 : 1,
    },
    badge: {
      alignSelf: "flex-start", backgroundColor: colors.statusWaiting + "22",
      borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginBottom: compact ? 8 : 14,
      flexDirection: "row", alignItems: "center", gap: 6,
    },
    badgeText: { fontSize: 11, color: colors.statusWaiting, fontFamily: "Inter_600SemiBold" },
    clientRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: compact ? 8 : 14 },
    clientName: { fontSize: compact ? 15 : 18, fontWeight: "700", color: colors.foreground, fontFamily: "Inter_700Bold" },
    clientPhone: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    row: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    routeText: { fontSize: compact ? 13 : 18, color: colors.foreground, flex: 1, fontFamily: "Inter_600SemiBold" },
    vehicleRow: {
      flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start",
      backgroundColor: colors.primary + "18", borderRadius: 8,
      paddingHorizontal: 10, paddingVertical: 6, marginTop: 4,
    },
    vehicleText: { fontSize: 12, color: colors.primary, fontFamily: "Inter_600SemiBold" },
    priceRow: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: colors.statusAccepted + "15", borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 8, marginTop: 8, alignSelf: "flex-start",
    },
    priceText: { fontSize: compact ? 14 : 16, fontWeight: "700", color: colors.statusAccepted, fontFamily: "Inter_700Bold" },
    payText: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
    actions: { flexDirection: "row", gap: 10, marginTop: compact ? 10 : 14 },
    acceptBtn: {
      flex: 2, backgroundColor: colors.primary, borderRadius: 14,
      paddingVertical: compact ? 10 : 14,
      alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8,
    },
    acceptText: { fontSize: compact ? 14 : 16, fontWeight: "700", color: "#000", fontFamily: "Inter_700Bold" },
    declineBtn: {
      flex: 1, backgroundColor: colors.muted, borderRadius: 14,
      paddingVertical: compact ? 10 : 14, alignItems: "center",
    },
    declineText: { fontSize: 14, color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
  });

  return (
    <Animated.View style={animStyle}>
      <View style={s.card}>
        <View style={s.badge}>
          <Feather name="clock" size={11} color={colors.statusWaiting} />
          <Text style={s.badgeText}>{compact ? "EM ESPERA" : "NOVA CORRIDA"}</Text>
        </View>
        <View style={s.clientRow}>
          <UserAvatar name={ride.clientName} photo={ride.clientPhoto} size={compact ? 36 : 48} mode="client" />
          <View>
            <Text style={s.clientName}>{ride.clientName}</Text>
            {(ride.clientAvgRating ?? 0) > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
                <StarRating rating={ride.clientAvgRating!} size={12} />
                <Text style={{ fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular" }}>
                  {ride.clientAvgRating!.toFixed(1)} ({ride.clientRideCount} corridas)
                </Text>
              </View>
            ) : (
              <Text style={{ fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular", marginTop: 2 }}>
                Sem avaliações ainda
              </Text>
            )}
          </View>
        </View>
        <View style={s.row}>
          <View style={[s.dot, { backgroundColor: colors.statusAccepted }]} />
          <Text style={s.routeText}>{ride.origin}</Text>
        </View>
        <View style={s.row}>
          <View style={[s.dot, { backgroundColor: colors.statusInProgress }]} />
          <Text style={s.routeText}>{ride.destination}</Text>
        </View>
        <View style={s.vehicleRow}>
          <MaterialCommunityIcons
            name={ride.vehicleType === "motorcycle" ? "motorbike" : "car"}
            size={15}
            color={colors.primary}
          />
          <Text style={[s.vehicleText, { color: ride.vehicleType === "motorcycle" ? colors.statusInProgress : colors.primary }]}>
            {ride.vehicleType === "motorcycle" ? "KD MOTO" : "KD CARRO"}
          </Text>
        </View>
        {ride.price !== undefined && (
          <View style={s.priceRow}>
            <Feather name="dollar-sign" size={14} color={colors.statusAccepted} />
            <Text style={s.priceText}>R$ {ride.price.toFixed(2).replace(".", ",")}</Text>
            <Text style={s.payText}>· {ride.payment === "pix" ? "PIX" : "Dinheiro"}</Text>
          </View>
        )}
        <View style={s.actions}>
          <TouchableOpacity style={s.acceptBtn} onPress={onAccept}>
            <Feather name="check" size={18} color="#000" />
            <Text style={s.acceptText}>Aceitar</Text>
          </TouchableOpacity>
          {!compact && (
            <TouchableOpacity style={s.declineBtn} onPress={onDecline}>
              <Text style={s.declineText}>Recusar</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

export default function DriverHome() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    user, isDriverOnline, setDriverOnline, activeRides, pendingRides,
    acceptRide, declineRide, startRide, finishRide, logout, unreadByRide,
    myRides, fetchMyRides, myRidesPage, cancelSoundAlerts,
  } = useApp();

  const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
  // confirmingFinish is keyed by rideId — null means no confirmation in progress
  const [confirmingFinishId, setConfirmingFinishId] = useState<string | null>(null);
  const [confirmingStartId, setConfirmingStartId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showAmount, setShowAmount] = useState(true);

  const toggleAnim = useSharedValue(isDriverOnline ? 1 : 0);

  useEffect(() => {
    toggleAnim.value = withTiming(isDriverOnline ? 1 : 0, { duration: 250 });
  }, [isDriverOnline]);

  useEffect(() => {
    fetchMyRides();
  }, []);

  useEffect(() => {
    const pendingIds = new Set(pendingRides.map((r) => r.id));
    setDeclinedIds((prev) => {
      const next = new Set<string>();
      prev.forEach((id) => { if (pendingIds.has(id)) next.add(id); });
      return next;
    });
  }, [pendingRides]);

  const toggleStyle = useAnimatedStyle(() => ({
    backgroundColor: toggleAnim.value > 0.5 ? colors.statusOnline : colors.statusOffline,
  }));

  const handleAccept = async (rideId: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setDeclinedIds((prev) => { const next = new Set(prev); next.delete(rideId); return next; });
    await acceptRide(rideId);
  };

  const handleDecline = (rideId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    cancelSoundAlerts();
    setDeclinedIds((prev) => new Set([...prev, rideId]));
  };

  const handleStart = async (rideId: string) => {
    if (confirmingStartId !== rideId) { setConfirmingStartId(rideId); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const ok = await startRide(rideId);
    if (ok) {
      setConfirmingStartId(null);
    } else {
      Alert.alert("Não foi possível iniciar", "Verifique sua conexão e tente novamente.");
    }
  };

  const handleFinish = async (rideId: string) => {
    if (confirmingFinishId !== rideId) { setConfirmingFinishId(rideId); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const ok = await finishRide(rideId);
    if (ok) {
      setConfirmingFinishId(null);
    } else {
      Alert.alert("Não foi possível finalizar", "Verifique sua conexão e tente novamente.");
    }
  };

  const visiblePending = pendingRides.filter((r) => !declinedIds.has(r.id));
  const declinedRides = pendingRides.filter((r) => declinedIds.has(r.id));
  const totalEarned = myRidesPage.totalValue;
  const rating = user?.rating ?? 0;
  const rideCount = user?.rideCount ?? 0;

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      paddingTop: Platform.OS === "web" ? 67 : insets.top + 8,
      paddingHorizontal: 24, paddingBottom: 16,
    },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
    driverInfo: { flexDirection: "row", alignItems: "center", gap: 12 },
    userName: { fontSize: 18, fontWeight: "700", color: colors.foreground, fontFamily: "Inter_700Bold" },
    userSub: { fontSize: 13, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    headerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
    // Stats row
    statsRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
    statCard: {
      flex: 1, backgroundColor: colors.card, borderRadius: 12, padding: 12,
      alignItems: "center", borderWidth: 1, borderColor: colors.border,
    },
    statValue: { fontSize: 18, fontWeight: "900", fontFamily: "Inter_700Bold" },
    statLabel: { fontSize: 10, color: colors.mutedForeground, fontFamily: "Inter_400Regular", marginTop: 2, textAlign: "center" },
    ratingCard: {
      backgroundColor: colors.primary + "18", borderRadius: 12, padding: 12,
      borderWidth: 1, borderColor: colors.primary + "44",
      flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14,
    },
    ratingLeft: {},
    ratingLabel: { fontSize: 11, color: colors.primary + "cc", fontFamily: "Inter_500Medium", marginBottom: 4 },
    ratingValue: { fontSize: 26, fontWeight: "900", color: colors.primary, fontFamily: "Inter_700Bold" },
    ratingCount: { fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular", marginTop: 2 },
    statusToggle: {
      borderRadius: 20, paddingVertical: 14, paddingHorizontal: 22,
      flexDirection: "row", alignItems: "center", gap: 12,
    },
    toggleIcon: {
      width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.2)",
      alignItems: "center", justifyContent: "center",
    },
    toggleLabel: { fontSize: 18, fontWeight: "800", color: "#fff", fontFamily: "Inter_700Bold" },
    toggleSub: { fontSize: 12, color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" },
    content: { flex: 1, paddingHorizontal: 24 },
    sectionTitle: {
      fontSize: 13, color: colors.mutedForeground, fontFamily: "Inter_500Medium",
      letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 12,
    },
    empty: { alignItems: "center", paddingVertical: 40, gap: 12 },
    emptyText: { fontSize: 16, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    activeCard: {
      backgroundColor: colors.card, borderRadius: colors.radius, padding: 20,
      borderWidth: 2, borderColor: colors.statusInProgress, marginBottom: 14,
    },
    activeBadge: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
    activeBadgeText: { fontSize: 15, fontWeight: "700", color: colors.statusInProgress, fontFamily: "Inter_700Bold" },
    clientRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
    clientName: { fontSize: 18, fontWeight: "700", color: colors.foreground, fontFamily: "Inter_700Bold" },
    clientPhone: { fontSize: 13, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    row: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    routeText: { fontSize: 15, color: colors.foreground, flex: 1, fontFamily: "Inter_400Regular" },
    vehicleRow: {
      flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start",
      backgroundColor: colors.primary + "18", borderRadius: 8,
      paddingHorizontal: 10, paddingVertical: 6, marginTop: 4,
    },
    vehicleText: { fontSize: 12, color: colors.primary, fontFamily: "Inter_600SemiBold" },
    priceRow: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: colors.statusAccepted + "15", borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 8, marginTop: 8, marginBottom: 4, alignSelf: "flex-start",
    },
    priceText: { fontSize: 16, fontWeight: "700", color: colors.statusAccepted, fontFamily: "Inter_700Bold" },
    payText: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
    activeActions: { flexDirection: "row", gap: 10, marginTop: 14 },
    chatBtnWrap: { position: "relative", flex: 1 },
    chatBtn: {
      flex: 1, backgroundColor: colors.muted, borderRadius: 14, paddingVertical: 14,
      alignItems: "center", borderWidth: 1, borderColor: colors.border,
      flexDirection: "row", justifyContent: "center", gap: 8,
    },
    chatText: { fontSize: 15, color: colors.foreground, fontFamily: "Inter_500Medium" },
    chatBadge: {
      position: "absolute", top: -6, right: -6,
      backgroundColor: colors.destructive, borderRadius: 10,
      minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 4,
      zIndex: 10,
    },
    chatBadgeText: { fontSize: 11, color: "#fff", fontWeight: "700", fontFamily: "Inter_700Bold" },
    finishBtn: {
      flex: 1, backgroundColor: colors.statusAccepted, borderRadius: 14, paddingVertical: 14,
      alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8,
    },
    finishBtnConfirm: {
      flex: 1, backgroundColor: colors.destructive, borderRadius: 14, paddingVertical: 14,
      alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8,
    },
    finishText: { fontSize: 16, fontWeight: "700", color: "#fff", fontFamily: "Inter_700Bold" },
    detailsBtn: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: colors.muted, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14,
      borderWidth: 1, borderColor: colors.border, marginBottom: 10,
    },
    detailsBtnText: { fontSize: 14, color: colors.foreground, fontFamily: "Inter_500Medium", flex: 1 },
    cancelConfirmBtn: {
      flex: 1, backgroundColor: colors.muted, borderRadius: 14, paddingVertical: 14,
      alignItems: "center", borderWidth: 1, borderColor: colors.border,
    },
    cancelConfirmText: { fontSize: 14, color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
    offlineMessage: { alignItems: "center", paddingVertical: 40, gap: 12 },
    offlineText: { fontSize: 16, color: colors.mutedForeground, fontFamily: "Inter_400Regular", textAlign: "center" },
    declinedSection: { marginBottom: 12 },
    declinedLabel: {
      fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_500Medium",
      letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 8,
    },
    historyToggle: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8,
    },
    historyTitle: { fontSize: 15, fontWeight: "700", color: colors.foreground, fontFamily: "Inter_700Bold" },
    historySubtitle: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    historyCard: {
      backgroundColor: colors.card, borderRadius: 12,
      padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.border,
    },
    historyRoute: { fontSize: 13, color: colors.foreground, fontFamily: "Inter_400Regular", marginBottom: 4 },
    historyMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    historyDate: { fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    historyAmount: { fontSize: 15, fontWeight: "700", color: colors.statusAccepted, fontFamily: "Inter_700Bold" },
    historyAmountNone: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    historyClient: { fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular", marginBottom: 4 },
    totalCard: {
      backgroundColor: colors.statusAccepted + "18", borderRadius: 12, padding: 14,
      flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12,
      borderWidth: 1, borderColor: colors.statusAccepted + "44",
    },
    totalLabel: { fontSize: 13, color: colors.statusAccepted, fontFamily: "Inter_600SemiBold" },
    totalValue: { fontSize: 20, fontWeight: "900", color: colors.statusAccepted, fontFamily: "Inter_700Bold" },
  });

  const listHeader = (
    <View>
      {activeRides.length > 0 && (
        <View>
          <Text style={s.sectionTitle}>
            {activeRides.length === 1 ? "Corrida em andamento" : `${activeRides.length} corridas em andamento`}
          </Text>
          {activeRides.map((ride) => {
            const rideUnread = unreadByRide[ride.id] ?? 0;
            const confirming = confirmingFinishId === ride.id;
            const confirmingStart = confirmingStartId === ride.id;
            return (
              <View key={ride.id} style={s.activeCard}>
                <View style={s.activeBadge}>
                  <Feather name="navigation" size={16} color={colors.statusInProgress} />
                  <Text style={s.activeBadgeText}>
                    {ride.status === "accepted" ? "Aguardando início" : "Em andamento"}
                  </Text>
                </View>
                <View style={s.clientRow}>
                  <UserAvatar name={ride.clientName} photo={ride.clientPhoto} size={50} mode="client" />
                  <View>
                    <Text style={s.clientName}>{ride.clientName}</Text>
                    {(ride.clientAvgRating ?? 0) > 0 ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
                        <StarRating rating={ride.clientAvgRating!} size={12} />
                        <Text style={{ fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular" }}>
                          {ride.clientAvgRating!.toFixed(1)}
                        </Text>
                      </View>
                    ) : (
                      <Text style={{ fontSize: 12, color: colors.mutedForeground, fontFamily: "Inter_400Regular", marginTop: 2 }}>
                        Novo passageiro
                      </Text>
                    )}
                  </View>
                </View>
                <View style={s.row}>
                  <View style={[s.dot, { backgroundColor: colors.statusAccepted }]} />
                  <Text style={s.routeText}>{ride.origin}</Text>
                </View>
                <View style={s.row}>
                  <View style={[s.dot, { backgroundColor: colors.statusInProgress }]} />
                  <Text style={s.routeText}>{ride.destination}</Text>
                </View>
                <View style={s.vehicleRow}>
                  <MaterialCommunityIcons
                    name={ride.vehicleType === "motorcycle" ? "motorbike" : "car"}
                    size={15}
                    color={colors.primary}
                  />
                  <Text style={[s.vehicleText, { color: ride.vehicleType === "motorcycle" ? colors.statusInProgress : colors.primary }]}>
                    {ride.vehicleType === "motorcycle" ? "KD MOTO" : "KD CARRO"}
                  </Text>
                </View>
                {ride.price !== undefined && (
                  <View style={s.priceRow}>
                    <Feather name="dollar-sign" size={14} color={colors.statusAccepted} />
                    <Text style={s.priceText}>R$ {ride.price.toFixed(2).replace(".", ",")}</Text>
                    <Text style={s.payText}>· {ride.payment === "pix" ? "PIX" : "Dinheiro"}</Text>
                  </View>
                )}
                <TouchableOpacity
                  style={s.detailsBtn}
                  onPress={() => router.push(`/ride-detail?rideId=${ride.id}` as any)}
                >
                  <Feather name="user" size={15} color={colors.foreground} />
                  <Text style={s.detailsBtnText}>Ver detalhes e chat</Text>
                  {rideUnread > 0 && (
                    <View style={s.chatBadge}>
                      <Text style={s.chatBadgeText}>{rideUnread > 99 ? "99+" : rideUnread}</Text>
                    </View>
                  )}
                  <Feather name="chevron-right" size={16} color={colors.mutedForeground} style={{ marginLeft: "auto" }} />
                </TouchableOpacity>
                <View style={s.activeActions}>
                  <View style={s.chatBtnWrap}>
                    <TouchableOpacity
                      style={s.chatBtn}
                      onPress={() => router.push(`/chat?rideId=${ride.id}` as any)}
                    >
                      <Feather name="message-circle" size={18} color={colors.foreground} />
                      <Text style={s.chatText}>Chat</Text>
                    </TouchableOpacity>
                    {rideUnread > 0 && (
                      <View style={s.chatBadge}>
                        <Text style={s.chatBadgeText}>{rideUnread > 99 ? "99+" : rideUnread}</Text>
                      </View>
                    )}
                  </View>
                  {ride.status === "accepted" ? (
                    confirmingStart ? (
                      <>
                        <TouchableOpacity style={s.finishBtnConfirm} onPress={() => handleStart(ride.id)}>
                          <Feather name="play" size={18} color="#fff" />
                          <Text style={s.finishText}>Confirmar início</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.cancelConfirmBtn} onPress={() => setConfirmingStartId(null)}>
                          <Text style={s.cancelConfirmText}>Voltar</Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <TouchableOpacity style={s.finishBtn} onPress={() => handleStart(ride.id)}>
                        <Feather name="play" size={18} color="#fff" />
                        <Text style={s.finishText}>Iniciar</Text>
                      </TouchableOpacity>
                    )
                  ) : confirming ? (
                    <>
                      <TouchableOpacity style={s.finishBtnConfirm} onPress={() => handleFinish(ride.id)}>
                        <Feather name="flag" size={18} color="#fff" />
                        <Text style={s.finishText}>Confirmar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={s.cancelConfirmBtn} onPress={() => setConfirmingFinishId(null)}>
                        <Text style={s.cancelConfirmText}>Voltar</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity style={s.finishBtn} onPress={() => handleFinish(ride.id)}>
                      <Feather name="flag" size={18} color="#fff" />
                      <Text style={s.finishText}>Finalizar</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
          {visiblePending.length > 0 && (
            <Text style={[s.sectionTitle, { marginTop: 4 }]}>Novas corridas</Text>
          )}
        </View>
      )}
      {activeRides.length === 0 && isDriverOnline && visiblePending.length > 0 && (
        <Text style={s.sectionTitle}>Novas corridas</Text>
      )}
    </View>
  );

  return (
    <View style={s.container}>
      <RatingModal />
      <View style={s.header}>
        <View style={s.topRow}>
          <View style={s.driverInfo}>
            <TouchableOpacity onPress={() => router.push("/profile")}>
              <UserAvatar name={user?.name ?? "?"} photo={user?.photo} size={44} mode="driver" />
            </TouchableOpacity>
            <View>
              <Text style={s.userName}>{user?.name}</Text>
              <Text style={s.userSub}>Motorista</Text>
            </View>
          </View>
          <View style={s.headerActions}>
            <TouchableOpacity style={{ padding: 8 }} onPress={() => router.push("/my-rides" as any)}>
              <Feather name="list" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
            <TouchableOpacity style={{ padding: 8 }} onPress={() => {
              if (Platform.OS === "web") {
            if (window.confirm("Tem certeza que deseja sair?")) {
              logout();
            }
          } else {
            Alert.alert("Sair da conta", "Tem certeza que deseja sair?", [
              { text: "Cancelar", style: "cancel" },
              { text: "Sair", style: "destructive", onPress: logout },
            ]);
          }
            }}>
              <Feather name="log-out" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats row */}
        <View style={s.statsRow}>
          <TouchableOpacity
            style={s.statCard}
            onPress={() => { setShowAmount((v) => !v); Haptics.selectionAsync(); }}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Text style={[s.statValue, { color: colors.statusAccepted }]}>
                {showAmount ? `R$ ${totalEarned.toFixed(0)}` : "• • •"}
              </Text>
              <Feather name={showAmount ? "eye" : "eye-off"} size={12} color={colors.mutedForeground} />
            </View>
            <Text style={s.statLabel}>Total ganho</Text>
          </TouchableOpacity>
          <View style={s.statCard}>
            <Text style={[s.statValue, { color: colors.primary }]}>{myRidesPage.total}</Text>
            <Text style={s.statLabel}>Corridas</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: colors.primary + "18", borderColor: colors.primary + "44" }]}>
            {rating > 0 ? (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Feather name="star" size={14} color={colors.primary} />
                  <Text style={[s.statValue, { color: colors.primary, fontSize: 20 }]}>{rating.toFixed(1)}</Text>
                </View>
                <Text style={[s.statLabel, { color: colors.primary }]}>{rideCount} avaliações</Text>
              </>
            ) : (
              <>
                <Feather name="star" size={18} color={colors.mutedForeground} />
                <Text style={s.statLabel}>Sem avaliações</Text>
              </>
            )}
          </View>
        </View>

        {user?.approvalStatus && user.approvalStatus !== "approved" && (
          <TouchableOpacity onPress={() => router.push("/profile" as any)}
            style={{ backgroundColor: colors.statusWaiting + "22", padding: 14, borderRadius: 12, marginBottom: 12 }}>
            <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold" }}>
              {user.approvalStatus === "rejected" ? "Cadastro precisa de correção" : "Cadastro em análise"}
            </Text>
            <Text style={{ color: colors.mutedForeground, marginTop: 4 }}>
              Confira foto e veículo no perfil. Você receberá corridas após a aprovação.
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity disabled={Boolean(user?.approvalStatus && user.approvalStatus !== "approved")}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setDriverOnline(!isDriverOnline); }}>
          <Animated.View style={[s.statusToggle, toggleStyle]}>
            <View style={s.toggleIcon}>
              <MaterialCommunityIcons name={isDriverOnline ? "car" : "car-off"} size={24} color="#fff" />
            </View>
            <View>
              <Text style={s.toggleLabel}>{isDriverOnline ? "Online" : "Offline"}</Text>
              <Text style={s.toggleSub}>{isDriverOnline ? "Recebendo corridas" : "Toque para ativar"}</Text>
            </View>
          </Animated.View>
        </TouchableOpacity>
      </View>

      <FlatList
        style={s.content}
        contentContainerStyle={{ paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 24 }}
        data={isDriverOnline ? visiblePending : []}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <RideCard
            ride={item}
            onAccept={() => handleAccept(item.id)}
            onDecline={() => handleDecline(item.id)}
          />
        )}
        ListFooterComponent={
          <View>
            {isDriverOnline && declinedRides.length > 0 && (
              <View style={s.declinedSection}>
                <Text style={s.declinedLabel}>Em espera (recusadas)</Text>
                {declinedRides.map((ride) => (
                  <RideCard
                    key={ride.id}
                    ride={ride}
                    onAccept={() => handleAccept(ride.id)}
                    onDecline={() => {}}
                    compact
                  />
                ))}
              </View>
            )}
            {myRides.length > 0 && (
              <View>
                <TouchableOpacity style={s.historyToggle} onPress={() => setShowHistory((v) => !v)}>
                  <View>
                    <Text style={s.historyTitle}>Histórico de corridas</Text>
                    <Text style={s.historySubtitle}>{myRidesPage.total} corrida{myRidesPage.total !== 1 ? "s" : ""} concluída{myRidesPage.total !== 1 ? "s" : ""}</Text>
                  </View>
                  <Feather name={showHistory ? "chevron-up" : "chevron-down"} size={20} color={colors.mutedForeground} />
                </TouchableOpacity>
                {showHistory && (
                  <View>
                    <TouchableOpacity
                      style={s.totalCard}
                      onPress={() => setShowAmount((v) => !v)}
                      activeOpacity={0.8}
                    >
                      <Text style={s.totalLabel}>Total ganho</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={s.totalValue}>
                          {showAmount ? `R$ ${totalEarned.toFixed(2).replace(".", ",")}` : "• • •"}
                        </Text>
                        <Feather name={showAmount ? "eye" : "eye-off"} size={14} color={colors.statusAccepted + "88"} />
                      </View>
                    </TouchableOpacity>
                    {myRides.slice(0, 5).map((ride) => (
                      <View key={ride.id} style={s.historyCard}>
                        <Text style={s.historyClient}>Passageiro: {ride.clientName}</Text>
                        <Text style={s.historyRoute}>{ride.origin} → {ride.destination}</Text>
                        <View style={s.historyMeta}>
                          <Text style={s.historyDate}>
                            {new Date(ride.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}
                          </Text>
                          {ride.price !== undefined ? (
                            <Text style={s.historyAmount}>R$ {ride.price.toFixed(2).replace(".", ",")}</Text>
                          ) : (
                            <Text style={s.historyAmountNone}>Sem valor</Text>
                          )}
                        </View>
                      </View>
                    ))}
                      <TouchableOpacity onPress={() => router.push('/my-rides')} style={{ padding: 16, alignItems: 'center' }} accessibilityRole="button">
                        <Text style={{ color: colors.primary, fontWeight: '600' }}>Ver todas as corridas</Text>
                      </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          !isDriverOnline ? (
            <View style={s.offlineMessage}>
              <MaterialCommunityIcons name="car-off" size={48} color={colors.mutedForeground} />
              <Text style={s.offlineText}>Você está offline{"\n"}Ative para receber corridas</Text>
            </View>
          ) : activeRides.length === 0 && visiblePending.length === 0 && declinedRides.length === 0 ? (
            <View style={s.empty}>
              <MaterialCommunityIcons name="clock-outline" size={48} color={colors.mutedForeground} />
              <Text style={s.emptyText}>Aguardando corridas...</Text>
            </View>
          ) : undefined
        }
      />
    </View>
  );
}
