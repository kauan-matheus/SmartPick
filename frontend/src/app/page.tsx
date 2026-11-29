"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { getStoredAuth } from "@/lib/auth-session";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getLandingPath() {
  const auth = getStoredAuth();
  if (!auth) return "/login";
  return auth.usuario.type === "MANAGER"
    ? "/gestor/dashboard"
    : "/tarefas-designadas";
}

export default function Home() {
  const router = useRouter();
  const landingPath = useSyncExternalStore(
    subscribeToStorage,
    getLandingPath,
    () => "/login",
  );

  useEffect(() => {
    router.replace(landingPath);
  }, [landingPath, router]);

  return (
    <main
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-neutral-500"
    >
      Verificando acesso...
    </main>
  );
}
