"use client";

import {
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { getStoredAuth } from "@/lib/auth-session";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function hasPageAuth(allowManager: boolean) {
  const type = getStoredAuth()?.usuario.type;
  return type === "EMPLOYEE" || (allowManager && type === "MANAGER");
}

export function AuthGuard({
  children,
  allowManager = false,
}: {
  children: ReactNode;
  allowManager?: boolean;
}) {
  const router = useRouter();
  const isAuthorized = useSyncExternalStore(
    subscribeToStorage,
    () => hasPageAuth(allowManager),
    () => false,
  );

  useEffect(() => {
    if (isAuthorized) return;

    const auth = getStoredAuth();
    if (auth?.usuario.type === "MANAGER") {
      router.replace("/gestor/dashboard");
    } else {
      router.replace("/login");
    }
  }, [isAuthorized, router]);

  if (!isAuthorized) {
    return (
      <main
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-neutral-500"
      >
        Verificando acesso...
      </main>
    );
  }

  return children;
}
