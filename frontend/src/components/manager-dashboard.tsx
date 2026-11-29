"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  LogOut,
  PackageCheck,
  Warehouse,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { BottomNav } from "@/components/bottom-nav";
import { Sidebar } from "@/components/sidebar";
import { managerSessionStorageKey } from "@/lib/manager-session";

const metrics = [
  {
    label: "Pedidos pendentes",
    shortLabel: "Pendentes",
    value: 18,
    description: "Aguardando conclusão",
    icon: Clock3,
    iconClass: "bg-orange-50 text-orange-700",
    barClass: "bg-[#ed8a24]",
    valueClass: "text-[#c96d10]",
  },
  {
    label: "Pedidos concluídos",
    shortLabel: "Concluídos",
    value: 42,
    description: "Finalizados pela operação",
    icon: CheckCircle2,
    iconClass: "bg-emerald-50 text-emerald-700",
    barClass: "bg-[#3caa72]",
    valueClass: "text-[#278354]",
  },
  {
    label: "Total de pedidos",
    shortLabel: "Total recebido",
    value: 60,
    description: "Pedidos recebidos no período",
    icon: PackageCheck,
    iconClass: "bg-blue-50 text-blue-700",
    barClass: "bg-[#4386d7]",
    valueClass: "text-[#3475c0]",
  },
] satisfies {
  label: string;
  shortLabel: string;
  value: number;
  description: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  iconClass: string;
  barClass: string;
  valueClass: string;
}[];

const chartMaximum = Math.max(...metrics.map((metric) => metric.value));
const chartTicks = [
  chartMaximum,
  Math.round((chartMaximum * 2) / 3),
  Math.round(chartMaximum / 3),
  0,
];

export function ManagerDashboard() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (sessionStorage.getItem(managerSessionStorageKey) !== "active") {
        router.replace("/login");
        return;
      }

      setIsAuthorized(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [router]);

  function handleLogout() {
    sessionStorage.removeItem(managerSessionStorageKey);
    router.replace("/login");
  }

  if (!isAuthorized) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#faf8f5] text-sm text-neutral-500">
        Verificando acesso...
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-[#faf8f5] md:flex">
      <Sidebar />
      <main className="min-h-dvh min-w-0 flex-1 bg-[#faf8f5] text-[#1c1917]">
      <header className="border-b border-[#e8e2d9] bg-[#faf8f5]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-orange-soft text-orange">
              <Warehouse className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold">SmartPick</p>
              <p className="text-xs text-neutral-500">Painel do gestor</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm text-neutral-700 transition-colors hover:bg-orange-soft hover:text-orange focus-visible:outline-2 focus-visible:outline-orange"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sair
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold md:text-2xl">
              Visão geral dos pedidos
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">
              Acompanhe os pedidos recebidos e o andamento da equipe.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-[#e8e2d9] bg-white px-3 py-1.5 text-xs font-medium text-neutral-600">
            Últimos 30 dias
          </span>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <Card
                key={metric.label}
                className="gap-2 rounded-2xl border-[#e8e2d9] bg-white p-2.5 shadow-sm sm:gap-4 sm:p-5 lg:p-6"
              >
                <div className="flex items-start justify-between gap-1 sm:gap-4">
                  <div className="min-w-0">
                    <p className="min-h-8 text-[11px] leading-4 font-medium text-neutral-600 sm:min-h-0 sm:text-sm">
                      {metric.label}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums sm:mt-3 sm:text-4xl">
                      {metric.value}
                    </p>
                  </div>
                  <span className={`hidden size-11 shrink-0 items-center justify-center rounded-xl sm:flex ${metric.iconClass}`}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-[10px] leading-4 text-neutral-500 sm:text-xs">{metric.description}</p>
              </Card>
            );
          })}
        </div>

        <Card className="gap-0 rounded-2xl border-[#e8e2d9] bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Pedidos por situação</h2>
              <p className="mt-1 text-sm text-neutral-500">
                Comparativo entre pendentes, concluídos e total recebido.
              </p>
            </div>
          </div>

          <div
            role="img"
            aria-label={`Gráfico de pedidos: ${metrics[0].value} pendentes, ${metrics[1].value} concluídos e ${metrics[2].value} no total.`}
            className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 sm:gap-5"
          >
            <div className="flex h-72 flex-col justify-between pb-9 text-right text-xs tabular-nums text-neutral-400" aria-hidden="true">
              {chartTicks.map((tick, index) => (
                <span key={`${tick}-${index}`}>{tick}</span>
              ))}
            </div>

            <div className="relative h-72 min-w-0">
              <div className="absolute inset-x-0 top-0 bottom-9 flex flex-col justify-between" aria-hidden="true">
                {chartTicks.map((tick, index) => (
                  <div key={`${tick}-grid-${index}`} className="border-t border-dashed border-[#e8e2d9]" />
                ))}
              </div>

              <div className="absolute inset-x-0 top-0 bottom-9 flex items-end justify-around gap-3 sm:gap-8">
                {metrics.map((metric, index) => (
                  <div key={metric.label} className="flex h-full min-w-0 flex-1 items-end justify-center">
                    <div
                      className={`manager-chart-bar w-full max-w-24 rounded-t-xl ${metric.barClass}`}
                      style={{
                        height: `${(metric.value / chartMaximum) * 100}%`,
                        animationDelay: `${index * 140}ms`,
                      }}
                      aria-hidden="true"
                    />
                  </div>
                ))}
              </div>

              <div className="absolute inset-x-0 bottom-0 grid grid-cols-3 gap-3 text-center">
                {metrics.map((metric) => (
                  <div key={`${metric.label}-axis`} className="min-w-0">
                    <p className="truncate text-xs font-medium text-neutral-600 sm:text-sm">
                      {metric.shortLabel}
                    </p>
                    <p className={`mt-1 text-xs font-semibold tabular-nums ${metric.valueClass}`}>
                      {metric.value} pedidos
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-6 border-t border-[#e8e2d9] pt-4 text-xs leading-5 text-neutral-500">
            Indicadores de demonstração. A integração dos dados reais será feita posteriormente.
          </p>
        </Card>
      </div>
      </main>
      <BottomNav />
    </div>
  );
}
