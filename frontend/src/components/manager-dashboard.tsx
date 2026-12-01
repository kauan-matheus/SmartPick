"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CheckCircle2,
  Clock3,
  Download,
  LogOut,
  Minus,
  PackageCheck,
  RotateCw,
  Warehouse,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { BottomNav } from "@/components/bottom-nav";
import { Sidebar } from "@/components/sidebar";
import { clearSession, getStoredAuth } from "@/lib/auth-session";
import { getErrorMessage } from "@/lib/auth";
import { managerSessionStorageKey } from "@/lib/manager-session";
import { api } from "@/lib/api";
import { getOrders, type Order, type OrderStatus } from "@/lib/orders";

const metrics = [
  {
    label: "Pedidos pendentes",
    key: "pending",
    shortLabel: "Pendentes",
    barClass: "bg-[#ed8a24]",
  },
  {
    label: "Pedidos concluídos",
    key: "completed",
    shortLabel: "Concluídos",
    barClass: "bg-[#3caa72]",
  },
  {
    label: "Total de pedidos",
    key: "total",
    shortLabel: "Total recebido",
    barClass: "bg-[#4386d7]",
  },
] satisfies {
  key: "pending" | "completed" | "total";
  label: string;
  shortLabel: string;
  barClass: string;
}[];

type PeriodOption =
  | "last-7-days"
  | "last-15-days"
  | "last-30-days"
  | "current-month"
  | "last-month"
  | "last-year"
  | "custom";

const periodOptions: { value: PeriodOption; label: string }[] = [
  { value: "last-7-days", label: "Últimos 7 dias" },
  { value: "last-15-days", label: "Últimos 15 dias" },
  { value: "last-30-days", label: "Últimos 30 dias" },
  { value: "current-month", label: "Mês atual" },
  { value: "last-month", label: "Último mês" },
  { value: "last-year", label: "Último ano" },
  { value: "custom", label: "Período personalizado" },
];

interface DateRange {
  start: Date;
  end: Date;
}

interface TimelineBucket {
  start: Date;
  end: Date;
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
  if (period === "last-7-days" || period === "last-30-days") {
    const start = new Date(today);
    start.setDate(start.getDate() - (period === "last-7-days" ? 6 : 29));
    return { start, end: today };
  }
  if (period === "current-month") {
    return {
      start: new Date(today.getFullYear(), today.getMonth(), 1, 12),
      end: today,
    };
  }

  return {
    start: subtractMonths(today, period === "last-month" ? 1 : 12),
    end: today,
  };
}

interface ApiHistoricOrder {
  event: number | string;
  creationDate: string;
  orderId: string;
}

interface DashboardOrderRecord {
  createdAt: string;
  status: OrderStatus | null;
  pickupAt: number | null;
}

function isOrderCreated(value: number | string) {
  const normalized = String(value).trim().toUpperCase();
  return normalized === "0" || normalized === "ORDERCREATED";
}

function getCreatedAtFromOrderId(orderId: string) {
  const normalized = orderId.replaceAll("-", "");
  if (!/^[\da-f]{32}$/i.test(normalized) || normalized[12] !== "7") {
    return null;
  }

  const timestamp = Number.parseInt(normalized.slice(0, 12), 16);
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function calendarDayNumber(date: Date) {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

function isInRange(value: string, range: DateRange) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const day = calendarDayNumber(date);
  return (
    day >= calendarDayNumber(range.start) &&
    day <= calendarDayNumber(range.end)
  );
}

function getPreviousDateRange(range: DateRange | null): DateRange | null {
  if (!range) return null;
  const durationInDays =
    calendarDayNumber(range.end) - calendarDayNumber(range.start) + 1;
  const end = new Date(range.start);
  end.setDate(end.getDate() - 1);
  const start = new Date(end);
  start.setDate(start.getDate() - durationInDays + 1);
  return { start, end };
}

interface PeriodSummary {
  completed: number;
  pending: number;
  total: number;
}

function summarizePeriod(
  records: DashboardOrderRecord[],
  range: DateRange | null,
): PeriodSummary {
  if (!range) return { completed: 0, pending: 0, total: 0 };

  const createdOrders = records.filter((record) =>
    isInRange(record.createdAt, range),
  );
  const completed = createdOrders.filter(
    (record) => record.status === "concluido",
  ).length;

  return {
    completed,
    pending: createdOrders.filter(
      (record) =>
        record.status !== null &&
        record.status !== "concluido" &&
        record.status !== "cancelado",
    ).length,
    total: createdOrders.length,
  };
}

function percentageChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatComparisonRange(range: DateRange | null) {
  if (!range) return null;

  const durationInDays =
    calendarDayNumber(range.end) - calendarDayNumber(range.start) + 1;
  if (durationInDays > 45) {
    return `${formatMonthYear(range.start)}–${formatMonthYear(range.end)}`;
  }

  const day = (date: Date) =>
    new Intl.DateTimeFormat("pt-BR", { day: "2-digit" }).format(date);
  const month = (date: Date) =>
    new Intl.DateTimeFormat("pt-BR", { month: "2-digit" }).format(date);
  if (
    range.start.getMonth() === range.end.getMonth() &&
    range.start.getFullYear() === range.end.getFullYear()
  ) {
    return `${day(range.start)}–${day(range.end)}/${month(range.start)}`;
  }
  return `${day(range.start)}/${month(range.start)}–${day(range.end)}/${month(range.end)}`;
}

function formatMonthYear(date: Date) {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "2-digit",
  }).formatToParts(date);
  const month = parts.find((part) => part.type === "month")?.value;
  const year = parts.find((part) => part.type === "year")?.value;
  return `${month?.replace(".", "")}/${year}`;
}

function formatBucketLabel(start: Date, end: Date, durationInDays: number) {
  const day = (date: Date) =>
    new Intl.DateTimeFormat("pt-BR", { day: "2-digit" }).format(date);
  const month = (date: Date) =>
    new Intl.DateTimeFormat("pt-BR", { month: "2-digit" }).format(date);
  if (durationInDays > 90) {
    if (
      start.getMonth() === end.getMonth() &&
      start.getFullYear() === end.getFullYear()
    ) {
      return formatMonthYear(start);
    }
    return `${day(start)}/${month(start)}–${day(end)}/${month(end)}`;
  }

  if (calendarDayNumber(start) === calendarDayNumber(end)) {
    return `${day(start)}/${month(start)}`;
  }

  if (
    start.getMonth() === end.getMonth() &&
    start.getFullYear() === end.getFullYear()
  ) {
    return `${day(start)}–${day(end)}/${month(start)}`;
  }

  return `${day(start)}/${month(start)}–${day(end)}/${month(end)}`;
}

function AnimatedMetricValue({ value }: { value: number | string }) {
  const isPercent = typeof value === "string" && value.endsWith("%");
  const target = typeof value === "number" ? value : Number(value.replace("%", ""));
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    setCurrent(0);
    if (!Number.isFinite(target) || target <= 0) {
      setCurrent(Number.isFinite(target) ? target : 0);
      return;
    }

    const duration = 800;
    let startTime: number | null = null;
    let frame = 0;

    function animate(timestamp: number) {
      if (startTime === null) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(target * easedProgress));
      if (progress < 1) frame = requestAnimationFrame(animate);
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <>
      {current.toLocaleString("pt-BR")}
      {isPercent ? "%" : ""}
    </>
  );
}

function createTimeline(
  period: PeriodOption,
  range: DateRange | null,
  records: DashboardOrderRecord[],
): TimelineBucket[] {
  if (!range) return [];

  const durationInDays =
    calendarDayNumber(range.end) - calendarDayNumber(range.start) + 1;
  const useMonthlyBuckets =
    period === "last-year" ||
    (period === "custom" && durationInDays > 90);
  let buckets: TimelineBucket[];

  if (useMonthlyBuckets) {
    buckets = [];
    const monthCursor = new Date(
      range.start.getFullYear(),
      range.start.getMonth(),
      1,
      12,
    );
    while (calendarDayNumber(monthCursor) <= calendarDayNumber(range.end)) {
      const monthEnd = new Date(
        monthCursor.getFullYear(),
        monthCursor.getMonth() + 1,
        0,
        12,
      );
      const bucketStart =
        calendarDayNumber(monthCursor) < calendarDayNumber(range.start)
          ? range.start
          : new Date(monthCursor);
      const bucketEnd =
        calendarDayNumber(monthEnd) > calendarDayNumber(range.end)
          ? range.end
          : monthEnd;
      buckets.push({
        start: bucketStart,
        end: bucketEnd,
        label: formatMonthYear(monthCursor),
        pending: 0,
        completed: 0,
        total: 0,
      });
      monthCursor.setMonth(monthCursor.getMonth() + 1);
    }
  } else {
    const bucketCount =
      period === "last-7-days"
        ? 7
        : period === "last-15-days"
          ? 5
          : period === "last-30-days" ||
              period === "current-month" ||
              period === "last-month"
            ? 6
            : durationInDays <= 15
              ? Math.max(1, Math.ceil(durationInDays / 3))
              : durationInDays <= 45
                ? 6
                : Math.min(12, Math.max(6, Math.ceil(durationInDays / 30)));
    buckets = Array.from({ length: bucketCount }, (_, index) => {
      const bucketStartOffset = Math.floor(
        (index * durationInDays) / bucketCount,
      );
      const bucketEndOffset = Math.max(
        bucketStartOffset,
        Math.floor(((index + 1) * durationInDays) / bucketCount) - 1,
      );
      const bucketStart = new Date(range.start);
      bucketStart.setDate(bucketStart.getDate() + bucketStartOffset);
      const bucketEnd = new Date(range.start);
      bucketEnd.setDate(bucketEnd.getDate() + bucketEndOffset);

      return {
        start: bucketStart,
        end: bucketEnd,
        label: formatBucketLabel(bucketStart, bucketEnd, durationInDays),
        pending: 0,
        completed: 0,
        total: 0,
      };
    });
  }

  const rangeStart = calendarDayNumber(range.start);
  const rangeEnd = calendarDayNumber(range.end);
  for (const record of records) {
    const createdAt = new Date(record.createdAt);
    if (!Number.isFinite(createdAt.getTime())) continue;

    const createdDay = calendarDayNumber(createdAt);
    if (createdDay < rangeStart || createdDay > rangeEnd) continue;

    const offset = createdDay - rangeStart;
    const bucketIndex = useMonthlyBuckets
      ? buckets.findIndex(
          (bucket) =>
            createdDay >= calendarDayNumber(bucket.start) &&
            createdDay <= calendarDayNumber(bucket.end),
        )
      : Math.min(
          buckets.length - 1,
          Math.floor((offset * buckets.length) / durationInDays),
        );
    if (bucketIndex < 0) continue;
    const bucket = buckets[bucketIndex];
    bucket.total += 1;
    if (record.status === "concluido") bucket.completed += 1;
    else if (record.status && record.status !== "cancelado") bucket.pending += 1;
  }

  return buckets;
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
  const calendarRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!isOpen) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!calendarRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  return (
    <div className="relative" ref={calendarRef}>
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
  const [dashboardRecords, setDashboardRecords] = useState<DashboardOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [period, setPeriod] = useState<PeriodOption>("last-15-days");
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [activeBucketIndex, setActiveBucketIndex] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState({
    pending: true,
    completed: true,
    total: true,
  });
  const periodMenuRef = useRef<HTMLDivElement>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [orders, historyResponse] = await Promise.all([
        getOrders(),
        api.get<ApiHistoricOrder[]>("/api/Historic/HistoricoPedidos"),
      ]);
      const ordersById = new Map<string, Order>(
        orders.map((order) => [order.id.toLowerCase(), order] as const),
      );
      const createdEvents = new Map<string, string>();

      for (const event of historyResponse.data) {
        const orderId = event.orderId.toLowerCase();
        if (isOrderCreated(event.event) && !createdEvents.has(orderId)) {
          createdEvents.set(orderId, event.creationDate);
        }
      }

      const orderIds = new Set([...createdEvents.keys(), ...ordersById.keys()]);
      setDashboardRecords(
        [...orderIds].flatMap((orderId) => {
          const order = ordersById.get(orderId);
          const createdAt =
            createdEvents.get(orderId) ??
            (order ? getCreatedAtFromOrderId(order.id) : null);
          if (!createdAt) return [];

          return [{
            createdAt,
            status: order?.status ?? null,
            pickupAt: order?.pickupAt ?? null,
          }];
        }),
      );
      setLastUpdatedAt(new Date());
    } catch (error) {
      setLoadError(
        getErrorMessage(error, "Não foi possível carregar os indicadores do banco."),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const todayValue = toDateValue(new Date());
  const dateRange = getDateRange(period, startDate, endDate);
  const chartData = createTimeline(period, dateRange, dashboardRecords);
  const previousDateRange = getPreviousDateRange(dateRange);
  const currentSummary = summarizePeriod(dashboardRecords, dateRange);
  const previousSummary = summarizePeriod(dashboardRecords, previousDateRange);
  const summaryCards = [
    {
      key: "completed",
      label: "Pedidos concluídos",
      value: currentSummary.completed,
      previousValue: previousSummary.completed,
      icon: CheckCircle2,
      iconClass: "bg-orange text-white",
      href: "/gestor/pedidos?status=completed",
    },
    {
      key: "total",
      label: "Total de pedidos",
      value: currentSummary.total,
      previousValue: previousSummary.total,
      icon: PackageCheck,
      iconClass: "bg-neutral-100 text-[#1c1917]",
      href: "/gestor/pedidos?status=all",
    },
    {
      key: "pending",
      label: "Pedidos pendentes",
      value: currentSummary.pending,
      previousValue: previousSummary.pending,
      icon: Clock3,
      iconClass: "bg-orange-soft text-orange",
      href: "/gestor/pedidos?status=pending",
    },
  ].map((metric) => ({
    ...metric,
    change: percentageChange(metric.value, metric.previousValue),
  }));
  const visibleMetrics = metrics.filter((metric) => visibleSeries[metric.key]);
  const chartMaximum = Math.max(
    1,
    ...chartData.flatMap((bucket) =>
      visibleMetrics.map((metric) => bucket[metric.key]),
    ),
  );
  const chartTicks = [
    chartMaximum,
    Math.round((chartMaximum * 2) / 3),
    Math.round(chartMaximum / 3),
    0,
  ];
  const hasOrdersInRange = chartData.some((bucket) => bucket.total > 0);
  const now = lastUpdatedAt?.getTime() ?? 0;
  const activeOrders = dashboardRecords.filter(
    (record) =>
      record.status !== null &&
      record.status !== "concluido" &&
      record.status !== "cancelado",
  );
  const overdueCount = activeOrders.filter(
    (record) => record.pickupAt !== null && record.pickupAt < now,
  ).length;
  const dueSoonCount = activeOrders.filter(
    (record) =>
      record.pickupAt !== null &&
      record.pickupAt >= now &&
      record.pickupAt <= now + 24 * 60 * 60 * 1000,
  ).length;

  function exportChartCsv() {
    const escapeCsv = (value: string | number) =>
      `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ["Período", ...metrics.map((metric) => metric.shortLabel)],
      ...chartData.map((bucket) => [
        `${formatShortDate(bucket.start)} a ${formatShortDate(bucket.end)}`,
        bucket.pending,
        bucket.completed,
        bucket.total,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(";")).join("\r\n")}`;
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "smartpick-dashboard.csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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

  useEffect(() => {
    if (isAuthorized) void loadDashboardData();
  }, [isAuthorized, loadDashboardData]);

  useEffect(() => {
    if (!periodMenuOpen) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!periodMenuRef.current?.contains(event.target as Node)) {
        setPeriodMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [periodMenuOpen]);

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
          <div className="flex items-center gap-2 font-semibold md:hidden">
            <span className="flex size-8 items-center justify-center rounded-lg bg-orange-soft text-orange">
              <Warehouse className="size-4" aria-hidden="true" />
            </span>
            SmartPick
          </div>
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
            <div className="flex items-center gap-2">
              <div className="relative" ref={periodMenuRef}>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={periodMenuOpen}
                  aria-label="Período do dashboard"
                  onClick={() => setPeriodMenuOpen((open) => !open)}
                  className="flex min-h-9 items-center gap-2 rounded-full border border-[#e8e2d9] bg-white px-4 py-1.5 text-xs font-medium text-neutral-600 outline-none transition hover:border-orange/60 focus-visible:ring-2 focus-visible:ring-orange"
                >
                  <span>{periodOptions.find((option) => option.value === period)?.label}</span>
                  <ChevronDown className={`size-3.5 transition-transform ${periodMenuOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {periodMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Períodos disponíveis"
                    className="absolute right-0 top-full z-30 mt-2 min-w-52 rounded-2xl border border-[#e8e2d9] bg-white p-1.5 shadow-lg"
                  >
                    {periodOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={period === option.value}
                        onClick={() => {
                          setPeriod(option.value);
                          setPeriodMenuOpen(false);
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs transition ${
                          period === option.value
                            ? "bg-orange-soft font-semibold text-orange"
                            : "text-neutral-600 hover:bg-[#f7f4ef]"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => void loadDashboardData()}
                disabled={loading}
                aria-label="Atualizar indicadores"
                className="flex size-9 items-center justify-center rounded-full border border-[#e8e2d9] bg-white text-neutral-600 hover:bg-orange-soft hover:text-orange disabled:opacity-50"
              >
                <RotateCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={exportChartCsv}
                disabled={chartData.length === 0}
                aria-label="Exportar gráfico como CSV"
                className="flex min-h-9 items-center gap-2 rounded-full border border-[#e8e2d9] bg-white px-3 text-xs font-medium text-neutral-600 hover:bg-orange-soft hover:text-orange disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Exportar CSV</span>
              </button>
            </div>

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
            {lastUpdatedAt && (
              <p className="text-[11px] text-neutral-500">
                Atualizado em{" "}
                {new Intl.DateTimeFormat("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(lastUpdatedAt)}
              </p>
            )}
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              className="font-semibold underline"
            >
              Tentar novamente
            </button>
          </div>
        )}
        {loading && (
          <p role="status" className="mb-4 text-xs text-neutral-500">
            Atualizando dados do banco...
          </p>
        )}

        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {summaryCards.map((metric) => {
            const change = metric.key === "total" ? metric.change : null;
            const TrendIcon =
              change === null
                ? Minus
                : change > 0
                  ? ArrowUp
                  : change < 0
                    ? ArrowDown
                    : Minus;
            const Icon = metric.icon;
            const changeText =
              change === null
                ? "—"
                : `${change > 0 ? "+" : ""}${change}%`;
            const trendClass =
              change === null
                ? "bg-neutral-100 text-neutral-500"
                : change > 0
                  ? "bg-emerald-50 text-emerald-700"
                  : change < 0
                    ? "bg-red-50 text-red-700"
                    : "bg-neutral-100 text-neutral-500";

            return (
              <Link
                key={metric.key}
                href={metric.href}
                aria-label={`Abrir lista: ${metric.label}, ${metric.value} pedidos`}
                className="rounded-[1.5rem] outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
              >
                <Card className="h-full min-h-[210px] justify-between gap-5 rounded-[1.5rem] border-0 bg-white px-5 py-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:px-6 sm:py-6">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-4">
                      <span className={`flex size-12 shrink-0 items-center justify-center rounded-full sm:size-14 ${metric.iconClass}`}>
                        <Icon className="size-6 sm:size-7" aria-hidden="true" />
                      </span>
                      <h2 className="text-lg font-normal leading-tight text-[#111318] sm:text-xl">
                        {metric.label}
                      </h2>
                    </div>
                    <span
                      title={
                        metric.key === "pending"
                          ? "Pedidos recebidos que ainda não foram concluídos nem cancelados."
                          : metric.key === "completed"
                            ? "Pedidos cuja conclusão foi registrada no período selecionado."
                            : "Todos os pedidos recebidos no período selecionado, inclusive cancelados."
                      }
                      className="shrink-0 text-neutral-400"
                    >
                      <CircleAlert className="size-6" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="ml-1 text-4xl font-light tracking-tight tabular-nums text-[#111318] sm:text-5xl lg:text-6xl">
                    <AnimatedMetricValue value={metric.value} />
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium tabular-nums ${trendClass}`}>
                      <TrendIcon className="size-4" aria-hidden="true" />
                      {changeText}
                    </span>
                    <span className="text-sm text-neutral-500">
                      {metric.previousValue === 0
                        ? previousDateRange
                          ? `Sem pedidos em ${formatComparisonRange(previousDateRange)}`
                          : "Sem dados no período anterior"
                        : previousDateRange
                          ? `vs. ${metric.previousValue} em ${formatComparisonRange(previousDateRange)}`
                          : `vs. ${metric.previousValue} no período anterior`}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>

        {(overdueCount > 0 || dueSoonCount > 0) && (
          <div className="mb-6 flex flex-wrap gap-3">
            {overdueCount > 0 && (
              <Link
                href="/gestor/pedidos?status=overdue"
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <CircleAlert className="size-4" aria-hidden="true" />
                {overdueCount} {overdueCount === 1 ? "pedido atrasado" : "pedidos atrasados"}
              </Link>
            )}
            {dueSoonCount > 0 && (
              <Link
                href="/gestor/pedidos?status=due-soon"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
              >
                <Clock3 className="size-4" aria-hidden="true" />
                {dueSoonCount} {dueSoonCount === 1 ? "pedido vence em 24 h" : "pedidos vencem em 24 h"}
              </Link>
            )}
          </div>
        )}

        <Card className="gap-0 rounded-[2rem] border-0 bg-white p-4 shadow-sm sm:p-6 md:p-8">
          <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Pedidos por situação</h2>
              <p className="mt-1 text-sm text-neutral-500">
                Valores agrupados por intervalo. Passe o cursor ou foque uma barra para ver os números exatos.
              </p>
            </div>
          </div>

          {chartData.length === 0 ? (
            <p className="flex h-72 items-center justify-center text-center text-sm text-neutral-500">
              Selecione as datas inicial e final para visualizar o período.
            </p>
          ) : (
            <div
              role="group"
              aria-label="Gráfico de pedidos por intervalo, com séries selecionáveis."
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
                      <button
                        key={`${toDateValue(bucket.start)}-${bucketIndex}`}
                        type="button"
                        title={`${formatShortDate(bucket.start)} a ${formatShortDate(bucket.end)} — pendentes: ${bucket.pending}; concluídos: ${bucket.completed}; total: ${bucket.total}`}
                        aria-label={`${formatShortDate(bucket.start)} a ${formatShortDate(bucket.end)}. Pendentes: ${bucket.pending}. Concluídos: ${bucket.completed}. Total recebido: ${bucket.total}.`}
                        onMouseEnter={() => setActiveBucketIndex(bucketIndex)}
                        onMouseLeave={() => setActiveBucketIndex(null)}
                        onFocus={() => setActiveBucketIndex(bucketIndex)}
                        onBlur={() => setActiveBucketIndex(null)}
                        className="group relative flex h-full min-w-0 items-end justify-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-orange"
                      >
                        {visibleMetrics.map((metric, metricIndex) => {
                          const value = bucket[metric.key];

                          return (
                            <span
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
                      </button>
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
                        key={`${toDateValue(bucket.start)}-axis-${index}`}
                        className="whitespace-nowrap"
                      >
                        {bucket.label}
                      </span>
                    ))}
                  </div>

                  {activeBucketIndex !== null && chartData[activeBucketIndex] && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute top-2 z-10 min-w-40 -translate-x-1/2 rounded-lg border border-[#e8e2d9] bg-white/95 px-3 py-2 text-xs shadow-md"
                      style={{
                        left: `${((activeBucketIndex + 0.5) / chartData.length) * 100}%`,
                      }}
                    >
                      <p className="mb-1 font-semibold text-neutral-800">
                        {formatShortDate(chartData[activeBucketIndex].start)} a{" "}
                        {formatShortDate(chartData[activeBucketIndex].end)}
                      </p>
                      {metrics.map((metric) => (
                        <p key={metric.key} className="flex justify-between gap-4 text-neutral-600">
                          <span>{metric.shortLabel}</span>
                          <span className="font-medium tabular-nums">
                            {chartData[activeBucketIndex][metric.key]}
                          </span>
                        </p>
                      ))}
                    </div>
                  )}

                  {!hasOrdersInRange && (
                    <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-neutral-500">
                      Sem pedidos neste período.
                    </p>
                  )}
                  {visibleMetrics.length === 0 && (
                    <p className="pointer-events-none absolute inset-x-0 bottom-10 text-center text-xs text-neutral-500">
                      Ative uma série na legenda para exibir os valores.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <ul
            aria-label="Legenda do gráfico"
            className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#e8e2d9] pt-4 text-xs text-neutral-600 sm:text-sm"
          >
            {metrics.map((metric) => {
              const isVisible = visibleSeries[metric.key];
              return (
                <li key={`${metric.label}-legend`}>
                  <button
                    type="button"
                    aria-pressed={isVisible}
                    onClick={() =>
                      setVisibleSeries((current) => ({
                        ...current,
                        [metric.key]: !current[metric.key],
                      }))
                    }
                    className={`flex items-center gap-2 rounded-md px-2 py-1 outline-none transition focus-visible:ring-2 focus-visible:ring-orange ${
                      isVisible
                        ? "text-neutral-700"
                        : "text-neutral-400 line-through"
                    }`}
                  >
                    <span
                      className={`size-3 rounded-sm ${metric.barClass} ${
                        isVisible ? "" : "opacity-30"
                      }`}
                      aria-hidden="true"
                    />
                    {metric.shortLabel}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      </main>
      <BottomNav variant="manager" />
    </div>
  );
}
