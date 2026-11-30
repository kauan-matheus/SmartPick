"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  MapPin,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import {
  getCollectionReviewStorageKey,
  subscribeToCollectionReview,
  type CollectionReviewData,
} from "@/lib/collection-session";
import type { PickingPlan, PickingStop, TaskType } from "@/lib/picking";
import type { Order } from "@/lib/orders";
import { cn } from "@/lib/utils";

interface CollectionReviewProps {
  order: Order;
  taskType: TaskType;
  stopsByType: PickingPlan;
}

const taskTypes: TaskType[] = ["light", "heavy"];

interface ApiHistoricTask {
  event: number | string;
  creationDate: string;
  taskId: string;
}

function getServerSnapshot() {
  return "";
}

function parseRouteTime(value: string): number | null {
  const parts = value.trim().split(":").map(Number);
  if (parts.length < 1 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

function formatRouteTime(seconds: number) {
  const wholeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;
  if (minutes === 0) return `${remainingSeconds} s`;
  return `${minutes} min ${remainingSeconds} s`;
}

function parseReviewData(
  snapshot: string,
  stops: PickingStop[]
): CollectionReviewData | null {
  if (!snapshot) return null;

  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("collected" in parsed) ||
      !Array.isArray(parsed.collected) ||
      parsed.collected.length !== stops.length ||
      !("justified" in parsed) ||
      typeof parsed.justified !== "object" ||
      parsed.justified === null ||
      Array.isArray(parsed.justified)
    ) {
      return null;
    }

    const collectedValues = parsed.collected;
    const justifiedValues = parsed.justified;
    const collected: number[] = [];
    for (const [index, stop] of stops.entries()) {
      const quantity = collectedValues[index];
      if (
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > stop.quantity
      ) {
        return null;
      }
      collected.push(quantity);
    }

    const justified: Record<string, string> = {};
    for (const [stopId, reason] of Object.entries(justifiedValues)) {
      if (
        !stops.some((stop) => stop.id === stopId) ||
        typeof reason !== "string" ||
        !reason.trim()
      ) {
        return null;
      }
      justified[stopId] = reason;
    }

    const data = { collected, justified };
    return stops.every(
      (stop, index) =>
        collected[index] >= stop.quantity || Boolean(justified[stop.id])
    )
      ? data
      : null;
  } catch {
    return null;
  }
}

export function CollectionReview({ order, taskType, stopsByType }: CollectionReviewProps) {
  const router = useRouter();
  const storageKey = getCollectionReviewStorageKey(order.id, taskType);
  const otherTaskType = taskType === "light" ? "heavy" : "light";
  const allGroupsCompleted = taskTypes.every((type) =>
    stopsByType[type].length === 0 || stopsByType[type].every((stop) => stop.completed)
  );
  const [taskHistory, setTaskHistory] = useState<ApiHistoricTask[]>([]);
  useEffect(() => {
    let cancelled = false;
    api.get<ApiHistoricTask[]>("/api/Historic/HistoricoTarefas")
      .then(({ data }) => {
        if (!cancelled) setTaskHistory(data);
      })
      .catch(() => {
        if (!cancelled) setTaskHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleTaskTypes = useMemo(() => {
    const groups = allGroupsCompleted
      ? taskTypes.filter((type) => stopsByType[type].length > 0)
      : [taskType];
    if (groups.length < 2) return groups;

    const finishedAtByTaskId = new Map<string, number>();
    for (const event of taskHistory) {
      const isFinished = String(event.event).trim().toUpperCase() === "TASKFINISHED" || String(event.event) === "4";
      if (!isFinished) continue;
      const finishedAt = Date.parse(event.creationDate);
      if (!Number.isFinite(finishedAt)) continue;
      const taskId = event.taskId.toLowerCase();
      const previous = finishedAtByTaskId.get(taskId);
      if (previous === undefined || finishedAt > previous) {
        finishedAtByTaskId.set(taskId, finishedAt);
      }
    }

    const groupFinishedAt = (type: TaskType) => {
      const taskTimes = stopsByType[type]
        .map((stop) => finishedAtByTaskId.get(stop.id.toLowerCase()))
        .filter((time): time is number => time !== undefined);
      return taskTimes.length === stopsByType[type].length
        ? Math.max(...taskTimes)
        : null;
    };

    return [...groups].sort((first, second) => {
      const firstTime = groupFinishedAt(first);
      const secondTime = groupFinishedAt(second);
      if (firstTime === null && secondTime === null) return 0;
      if (firstTime === null) return 1;
      if (secondTime === null) return -1;
      return firstTime - secondTime;
    });
  }, [allGroupsCompleted, stopsByType, taskHistory, taskType]);
  const otherStorageKey = getCollectionReviewStorageKey(
    order.id,
    otherTaskType
  );
  const reviewSnapshotsValue = useSyncExternalStore(
    subscribeToCollectionReview,
    () => JSON.stringify(Object.fromEntries(
      taskTypes.map((type) => [
        type,
        sessionStorage.getItem(getCollectionReviewStorageKey(order.id, type)) ?? "",
      ]),
    )),
    getServerSnapshot
  );
  const reviewSnapshots: Partial<Record<TaskType, string>> = (() => {
    try {
      return JSON.parse(reviewSnapshotsValue || "{}") as Partial<Record<TaskType, string>>;
    } catch {
      return {};
    }
  })();
  const completedTypesSnapshot = useSyncExternalStore(
    subscribeToCollectionReview,
    () =>
      taskTypes
        .filter((type) => {
          const taskStops = stopsByType[type];
          const taskSnapshot = sessionStorage.getItem(
            getCollectionReviewStorageKey(order.id, type)
          );
          return (
            taskStops.length === 0 ||
            parseReviewData(taskSnapshot ?? "", taskStops) !== null ||
            taskStops.every((stop) => stop.completed)
          );
        })
        .join(","),
    getServerSnapshot
  );
  const completedTaskTypes = completedTypesSnapshot
    ? (completedTypesSnapshot.split(",") as TaskType[])
    : [];
  const reviewRows = visibleTaskTypes.flatMap((type) => {
    const groupStops = stopsByType[type];
    const savedReview = parseReviewData(reviewSnapshots[type] ?? "", groupStops);
    const groupReview = savedReview ?? {
      collected: groupStops.map((stop) => (stop.completed ? stop.quantity : 0)),
      justified: {},
    };
    return groupStops.map((stop, index) => ({
      stop,
      taskType: type,
      collected: groupReview.collected[index] ?? 0,
      justified: groupReview.justified[stop.id],
    }));
  });
  const collectedUnits = reviewRows.reduce((sum, row) => sum + row.collected, 0);
  const missingUnits = reviewRows.reduce(
    (sum, row) => sum + (row.justified ? Math.max(0, row.stop.quantity - row.collected) : 0),
    0,
  );
  const bestRouteSeconds = parseRouteTime(stopsByType.bestTime);
  const randomRouteSeconds = parseRouteTime(stopsByType.randomTime);
  const routeTimeDifference = bestRouteSeconds !== null && randomRouteSeconds !== null
    ? randomRouteSeconds - bestRouteSeconds
    : null;

  function handleClose() {
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(otherStorageKey);
    router.push(`/tarefas-designadas/${order.id}`);
  }

  return (
    <main className="flex w-full flex-1 flex-col px-4 pt-5 md:px-8 md:pt-8">
      <div className="-mx-4 -mt-5 border-b border-[#e8e2d9] bg-[#faf8f5] px-4 py-4 md:-mx-8 md:-mt-8 md:px-8 md:py-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(`/tarefas-designadas/${order.id}`)}
            aria-label="Voltar para tarefas designadas"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e8e2d9] bg-white text-neutral-700 transition hover:bg-[#f3efe9]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div>
            <h1 className="text-xl font-semibold md:text-2xl">Revisar coleta</h1>
            <p className="mt-1 text-sm text-neutral-500">
              {allGroupsCompleted && visibleTaskTypes.length > 1
                ? "Hist\u00f3rico coletado \u00b7 Grupos de tarefas Leves e Pesadas"
                : `Hist\u00f3rico coletado \u00b7 Grupo de tarefas ${taskType === "heavy" ? "Pesadas" : "Leves"}`}
            </p>
          </div>
        </div>
      </div>


      {bestRouteSeconds !== null && randomRouteSeconds !== null && (
        <Card className="mt-4 gap-3 rounded-2xl p-4 shadow-sm">
          <h2 className="flex items-center gap-2 font-semibold">
            <Clock3 className="size-4 text-orange" />
            Comparação dos tempos da rota
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-xs text-emerald-800">Concluída em</p>
              <p className="mt-1 text-lg font-semibold text-emerald-900">
                {formatRouteTime(bestRouteSeconds)}
              </p>
            </div>
            <div className="rounded-xl bg-[#f3efe9] p-3">
              <p className="text-xs text-neutral-600">Estimado sem sequência</p>
              <p className="mt-1 text-lg font-semibold text-neutral-900">
                {formatRouteTime(randomRouteSeconds)}
              </p>
            </div>
          </div>
          {routeTimeDifference !== null && (
            <p className="text-sm text-neutral-600">
              {routeTimeDifference > 0
                ? `A rota realizada economiza ${formatRouteTime(routeTimeDifference)} em relação à rota estimada sem sequência.`
                : routeTimeDifference < 0
                  ? `A melhor rota leva ${formatRouteTime(Math.abs(routeTimeDifference))} a mais que a rota aleatória.`
                  : "Os dois tempos são iguais."}
            </p>
          )}
        </Card>
      )}

      {missingUnits > 0 && (
        <div
          role="alert"
          className="mt-4 flex gap-3 rounded-xl border border-orange/30 bg-warn-bg p-3"
        >
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-orange" />
          <div className="text-sm">
            <p className="font-semibold text-warn-fg">
              {missingUnits}{" "}
              {missingUnits === 1
                ? "unidade não coletada"
                : "unidades não coletadas"}
            </p>
            <p className="mt-0.5 text-xs text-warn-fg">
              A tarefa pode ser concluída com ressalvas.
            </p>
          </div>
        </div>
      )}

      <section className="mt-4" aria-labelledby="review-items-title">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="review-items-title" className="font-semibold">
            Itens coletados
          </h2>
          <span className="text-xs text-neutral-500">Checado / status</span>
        </div>

        <Card className="gap-0 divide-y rounded-2xl shadow-sm">
          {reviewRows.map(({ stop, taskType: rowTaskType, collected, justified }) => {
            const complete = collected >= stop.quantity;

            return (
              <div
                key={stop.id}
                className="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center px-4 py-3"
              >
                <span className="text-lg font-bold">{stop.address}</span>
                <div className="min-w-0">
                  {visibleTaskTypes.length > 1 && (
                    <p className="mb-0.5 text-xs text-neutral-500">
                      Grupo de tarefas {rowTaskType === "heavy" ? "Pesadas" : "Leves"}
                    </p>
                  )}
                  <p className="font-semibold">{stop.name}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {stop.detail}
                  </p>
                  {justified && (
                    <p className="mt-0.5 text-xs text-warn-fg">
                      Justificativa: {justified}
                    </p>
                  )}
                </div>
                <div className="flex items-end justify-center">
                  <div className="flex flex-col items-end">
                    <span
                      className={cn(
                        "text-sm font-semibold",
                        complete ? "text-foreground" : "text-orange"
                      )}
                    >
                      {collected}/{stop.quantity}
                    </span>
                    {complete ? (
                      <CircleCheck className="mt-1 size-5 text-emerald-600" />
                    ) : justified ? (
                      <TriangleAlert className="mt-1 size-5 text-orange" />
                    ) : (
                      <CircleAlert className="mt-1 size-5 text-neutral-400" />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      </section>

      <Image
        src="/metric-validated.svg"
        alt="Métrica validada: um metro equivale a 0,07 minuto, aproximadamente 4,2 segundos"
        width={1036}
        height={200}
        className="mx-auto mt-4 h-auto w-[65%] max-w-sm rounded-2xl"
      />

      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-[#e8e2d9] bg-[#faf8f5]/95 px-4 pb-4 pt-3 backdrop-blur md:-mx-8 md:px-8">
        {!allGroupsCompleted && stopsByType[otherTaskType].length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(
              completedTaskTypes.includes(otherTaskType)
                ? `/revisar-coleta/${order.id}?tipo=${otherTaskType}`
                : `/coleta-guiada/${order.id}?tipo=${otherTaskType}`
            )}
            className="mb-3 h-12 w-full rounded-xl border border-orange/30 bg-orange-soft text-base font-semibold text-orange hover:bg-orange/15 hover:text-orange"
          >
            <ArrowRight className="size-5" />
            {completedTaskTypes.includes(otherTaskType) ? "Revisar coleta " : "Coleta "}
            {otherTaskType === "heavy" ? "Pesada" : "Leve"}
          </Button>
        )}
        <Button
          type="button"
          onClick={handleClose}
          className="h-12 w-full rounded-xl bg-orange text-base font-semibold text-white hover:bg-orange/90"
        >
          <ArrowLeft className="size-5" />
          Fechar revisão
        </Button>
      </div>
    </main>
  );
}
