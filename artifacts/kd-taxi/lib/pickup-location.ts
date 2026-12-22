import * as Location from "expo-location";

export interface PickupLocation {
  latitude: number;
  longitude: number;
}

export async function capturePickupLocation(): Promise<PickupLocation | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  const location = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const { latitude, longitude } = location.coords;
  return { latitude, longitude };
}
