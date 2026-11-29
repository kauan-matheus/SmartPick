"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogOut,
  PackageCheck,
  Warehouse,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { BottomNav } from "@/components/bottom-nav";
import { Sidebar } from "@/components/sidebar";
import { clearSession, getStoredAuth } from "@/lib/auth-session";
import { managerSessionStorageKey } from "@/lib/manager-session";

const metrics = [
  {
    label: "Pedidos pendentes",
    key: "pending",
    shortLabel: "Pendentes",
    description: "Aguardando conclusão",
    icon: Clock3,
    iconClass: "bg-orange-50 text-orange-700",
    barClass: "bg-[#ed8a24]",
  },
  {
    label: "Pedidos concluídos",
    key: "completed",
    shortLabel: "Concluídos",
    description: "Finalizados pela operação",
    icon: CheckCircle2,
    iconClass: "bg-emerald-50 text-emerald-700",
    barClass: "bg-[#3caa72]",
  },
  {
    label: "Total de pedidos",
    key: "total",
    shortLabel: "Total recebido",
    description: "Pedidos recebidos no período",
    icon: PackageCheck,
    iconClass: "bg-blue-50 text-blue-700",
    barClass: "bg-[#4386d7]",
  },
] satisfies {
  key: "pending" | "completed" | "total";
  label: string;
  shortLabel: string;
  description: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  iconClass: string;
  barClass: string;
}[];

type PeriodOption = "last-15-days" | "last-month" | "last-year" | "custom";

interface DateRange {
  start: Date;
  end: Date;
}

interface TimelineBucket {
  date: Date;
  label: string;
  pending: number;
  completed: number;
  total: number;
}

function parseDate(value: string) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function formatDate(value: string) {
  const date = parseDate(value);
  return date
    ? new Intl.DateTimeFormat("pt-BR").format(date)
    : "dd/mm/aaaa";
}

function toDateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function subtractMonths(date: Date, months: number) {
  const result = new Date(date);
  const originalDay = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() - months);
  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(originalDay, lastDay));
  return result;
}

function getDateRange(
  period: PeriodOption,
  startDate: string,
  endDate: string,
): DateRange | null {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  if (period === "custom") {
    const start = parseDate(startDate);
    const end = parseDate(endDate);
    const todayValue = toDateValue(today);
    if (
      !start ||
      !end ||
      start > end ||
      toDateValue(start) > todayValue ||
      toDateValue(end) > todayValue
    ) {
      return null;
    }
    return { start, end };
  }

  if (period === "last-15-days") {
    const start = new Date(today);
    start.setDate(start.getDate() - 14);
    return { start, end: today };
  }

  return {
    start: subtractMonths(today, period === "last-month" ? 1 : 12),
    end: today,
  };
}

function demoRate(dayNumber: number, offset: number) {
  const value = Math.sin((dayNumber + offset) * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function createTimeline(
  period: PeriodOption,
  range: DateRange | null,
): TimelineBucket[] {
  if (!range) return [];

  const dayInMs = 24 * 60 * 60 * 1000;
  const durationInDays =
    Math.floor((range.end.getTime() - range.start.getTime()) / dayInMs) + 1;
  const bucketCount =
    period === "last-15-days"
      ? 5
      : period === "last-month"
        ? 6
        : period === "last-year"
          ? 12
          : durationInDays <= 15
            ? Math.max(1, Math.ceil(durationInDays / 3))
            : durationInDays <= 45
              ? 6
              : Math.min(12, Math.max(6, Math.ceil(durationInDays / 30)));
  return Array.from({ length: bucketCount }, (_, index) => {
    const bucketStartOffset = Math.floor((index * durationInDays) / bucketCount);
    const bucketEndOffset =
      Math.floor(((index + 1) * durationInDays) / bucketCount) - 1;
    const bucketStart = new Date(range.start);
    bucketStart.setDate(bucketStart.getDate() + bucketStartOffset);
    const bucketDays = Math.max(1, bucketEndOffset - bucketStartOffset + 1);
    const dayNumber = Math.floor(bucketStart.getTime() / dayInMs);
    const pending = Math.round(
      bucketDays * (0.7 + demoRate(dayNumber, 0) * 0.8),
    );
    const completed = Math.round(
      bucketDays * (1.8 + demoRate(dayNumber, 137) * 1.5),
    );
    const total = pending + completed;
    const label =
      durationInDays <= 90
        ? new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit",
            month: "2-digit",
          }).format(bucketStart)
        : new Intl.DateTimeFormat("pt-BR", {
            month: "2-digit",
            year: "2-digit",
          })
            .format(bucketStart);

    return { date: bucketStart, label, pending, completed, total };
  });
}

function DatePicker({
  label,
  value,
  onChange,
  minDate,
  maxDate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  maxDate?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(
    () => parseDate(value) ?? new Date(),
  );
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(visibleMonth);
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(2024, 0, 8 + index);
    return new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
      .format(date)
      .replace(".", "");
  });

  function changeMonth(amount: number) {
    setVisibleMonth(new Date(year, month + amount, 1));
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`${label}: ${value ? formatDate(value) : "escolher data"}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          if (!isOpen) setVisibleMonth(parseDate(value) ?? new Date());
          setIsOpen((open) => !open);
        }}
        className="flex min-w-36 items-center justify-between gap-2 rounded-lg border border-[#e8e2d9] bg-white px-3 py-2 text-xs text-neutral-700 outline-none hover:bg-[#faf8f5] focus-visible:ring-2 focus-visible:ring-orange"
      >
        <span>{formatDate(value)}</span>
        <CalendarDays className="size-4 text-neutral-500" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-[#e8e2d9] bg-white p-3 shadow-lg"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => changeMonth(-1)}
              className="flex size-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-[#f3efe9]"
            >
              <ChevronLeft className="size-4" />
            </button>
            <p className="text-sm font-semibold capitalize text-[#1c1917]">
              {monthLabel}
            </p>
            <button
              type="button"
              aria-label="Próximo mês"
              onClick={() => changeMonth(1)}
              className="flex size-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-[#f3efe9]"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdays.map((weekday, index) => (
              <span
                key={`${weekday}-${index}`}
                className="py-1 text-[11px] font-medium capitalize text-neutral-500"
              >
                {weekday}
              </span>
            ))}
            {Array.from({ length: firstWeekday }, (_, index) => (
              <span key={`empty-${index}`} aria-hidden="true" />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const date = new Date(year, month, index + 1, 12);
              const dateValue = toDateValue(date);
              const isDisabled = Boolean(
                (minDate && dateValue < minDate) ||
                  (maxDate && dateValue > maxDate),
              );

              return (
                <button
                  key={dateValue}
                  type="button"
                  aria-label={new Intl.DateTimeFormat("pt-BR", {
                    dateStyle: "full",
                  }).format(date)}
                  aria-pressed={value === dateValue}
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(dateValue);
                    setIsOpen(false);
                  }}
                  className={`flex size-8 items-center justify-center rounded-lg text-xs transition-colors disabled:cursor-not-allowed disabled:text-neutral-300 ${
                    value === dateValue
                      ? "bg-orange font-semibold text-white"
                      : "text-neutral-700 hover:bg-orange-soft"
                  }`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ManagerDashboard() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [period, setPeriod] = useState<PeriodOption>("last-15-days");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const todayValue = toDateValue(new Date());
  const dateRange = getDateRange(period, startDate, endDate);
  const chartData = createTimeline(period, dateRange);
  const chartTotals = chartData.reduce(
    (totals, bucket) => ({
      pending: totals.pending + bucket.pending,
      completed: totals.completed + bucket.completed,
      total: totals.total + bucket.total,
    }),
    { pending: 0, completed: 0, total: 0 },
  );
  const chartMaximum = Math.max(
    1,
    ...chartData.flatMap((bucket) => [
      bucket.pending,
      bucket.completed,
      bucket.total,
    ]),
  );
  const chartTicks = [
    chartMaximum,
    Math.round((chartMaximum * 2) / 3),
    Math.round(chartMaximum / 3),
    0,
  ];

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const auth = getStoredAuth();
      if (auth?.usuario.type !== "MANAGER") {
        router.replace(
          auth?.usuario.type === "EMPLOYEE"
            ? "/tarefas-designadas"
            : "/login"
        );
        return;
      }

      setIsAuthorized(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [router]);

  function handleLogout() {
    clearSession();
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
      <Sidebar variant="manager" />
      <main className="min-h-dvh min-w-0 flex-1 bg-[#faf8f5] text-[#1c1917]">
      <header className="sticky top-0 z-20 border-b border-[#e8e2d9] bg-[#faf8f5]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 md:px-8">
          <button
            type="button"
            onClick={handleLogout}
            className="ml-auto flex min-h-10 items-center gap-2 rounded-xl px-3 py-1.5 text-sm text-neutral-700 transition hover:bg-orange-soft hover:text-orange focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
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
          <div className="flex w-fit flex-col items-start gap-2 sm:items-end">
            <select
              aria-label="Período do dashboard"
              value={period}
              onChange={(event) =>
                setPeriod(event.target.value as PeriodOption)
              }
              className="cursor-pointer rounded-full border border-[#e8e2d9] bg-white px-3 py-1.5 text-center text-xs font-medium text-neutral-600 outline-none [text-align-last:center] focus-visible:ring-2 focus-visible:ring-orange"
            >
              <option value="last-15-days">Últimos 15 dias</option>
              <option value="last-month">Último mês</option>
              <option value="last-year">Último ano</option>
              <option value="custom">Período personalizado</option>
            </select>

            {period === "custom" && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e8e2d9] bg-white p-2">
                <div className="flex items-center gap-2 text-xs text-neutral-600">
                  <span>De</span>
                  <DatePicker
                    label="Data inicial"
                    value={startDate}
                    maxDate={todayValue}
                    onChange={(nextDate) => {
                      setStartDate(nextDate);
                      if (endDate && nextDate > endDate) setEndDate("");
                    }}
                  />
                </div>
                <div className="flex items-center gap-2 text-xs text-neutral-600">
                  <span>Até</span>
                  <DatePicker
                    label="Data final"
                    value={endDate}
                    minDate={startDate || undefined}
                    maxDate={todayValue}
                    onChange={setEndDate}
                  />
                </div>
              </div>
            )}
          </div>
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
                      {chartTotals[metric.key]}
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

          {chartData.length === 0 ? (
            <p className="flex h-72 items-center justify-center text-center text-sm text-neutral-500">
              Selecione as datas inicial e final para visualizar o período.
            </p>
          ) : (
            <div
              role="img"
              aria-label="Gráfico de pedidos por data, com pendentes, concluídos e total recebido."
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 sm:gap-5"
            >
              <div className="flex h-72 flex-col justify-between pb-8 text-right text-xs tabular-nums text-neutral-400" aria-hidden="true">
                {chartTicks.map((tick, index) => (
                  <span key={`${tick}-${index}`}>{tick}</span>
                ))}
              </div>

              <div className="min-w-0 overflow-x-auto">
                <div
                  className="relative h-72"
                  style={{
                    minWidth: `${Math.max(520, chartData.length * 58)}px`,
                  }}
                >
                  <div className="absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between" aria-hidden="true">
                    {chartTicks.map((tick, index) => (
                      <div key={`${tick}-grid-${index}`} className="border-t border-dashed border-[#e8e2d9]" />
                    ))}
                  </div>

                  <div
                    className="absolute inset-x-0 top-0 bottom-8 grid items-end gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${chartData.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {chartData.map((bucket, bucketIndex) => (
                      <div
                        key={`${toDateValue(bucket.date)}-${bucketIndex}`}
                        className="flex h-full min-w-0 items-end justify-center gap-1"
                      >
                        {metrics.map((metric, metricIndex) => {
                          const value = bucket[metric.key];

                          return (
                            <div
                              key={metric.key}
                              className={`manager-chart-bar w-2 max-w-4 flex-1 rounded-t-md sm:w-3 ${metric.barClass}`}
                              style={{
                                height: `${(value / chartMaximum) * 100}%`,
                                animationDelay: `${bucketIndex * 70 + metricIndex * 45}ms`,
                              }}
                              aria-hidden="true"
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <div
                    className="absolute inset-x-0 bottom-0 grid h-8 items-center gap-1 text-center text-[10px] tabular-nums text-neutral-500 sm:text-xs"
                    style={{
                      gridTemplateColumns: `repeat(${chartData.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {chartData.map((bucket, index) => (
                      <span
                        key={`${toDateValue(bucket.date)}-axis-${index}`}
                        className="whitespace-nowrap"
                      >
                        {bucket.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <ul
            aria-label="Legenda do gráfico"
            className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#e8e2d9] pt-4 text-xs text-neutral-600 sm:text-sm"
          >
            {metrics.map((metric) => (
              <li key={`${metric.label}-legend`} className="flex items-center gap-2">
                <span
                  className={`size-3 rounded-sm ${metric.barClass}`}
                  aria-hidden="true"
                />
                {metric.shortLabel}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      </main>
      <BottomNav variant="manager" />
    </div>
  );
}
