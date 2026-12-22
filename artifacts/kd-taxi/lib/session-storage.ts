import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { createSessionStorage } from "./session-storage-core";

export const sessionStorage = createSessionStorage(
  AsyncStorage,
  Platform.OS === "web"
    ? undefined
    : {
        getItem: async (key) =>
          (await import("expo-secure-store")).getItemAsync(key),
        setItem: async (key, value) => {
          const secure = await import("expo-secure-store");
          await secure.setItemAsync(key, value, {
            keychainAccessible: secure.AFTER_FIRST_UNLOCK,
          });
        },
        removeItem: async (key) =>
          (await import("expo-secure-store")).deleteItemAsync(key),
      },
);
