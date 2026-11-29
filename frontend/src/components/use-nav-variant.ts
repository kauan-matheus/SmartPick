"use client";

import { useSyncExternalStore } from "react";
import { getStoredAuth } from "@/lib/auth-session";

export type NavigationVariant = "employee" | "manager";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSessionVariant(): NavigationVariant {
  return getStoredAuth()?.usuario.type === "MANAGER" ? "manager" : "employee";
}

export function useNavVariant(variant?: NavigationVariant) {
  const sessionVariant = useSyncExternalStore(
    subscribeToStorage,
    getSessionVariant,
    () => "employee" as const,
  );

  return variant ?? sessionVariant;
}
