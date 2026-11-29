"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  History,
  MapPin,
  MessageSquareWarning,
  Package,
  ScanLine,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  getCollectionReviewStorageKey,
  notifyCollectionReviewUpdated,
  type CollectionReviewData,
} from "@/lib/collection-session";
import type { PickingStop, TaskType } from "@/lib/picking";
import type { Order } from "@/lib/orders";
import { finishTasks } from "@/lib/tasks";
import { getErrorMessage } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface GuidedPickingProps {
  order: Order;
  taskType: TaskType;
  stops: PickingStop[];
}

const justifyReasons = [
  "Item não encontrado",
  "Item danificado",
  "Endereço bloqueado",
];

export function GuidedPicking({ order, taskType, stops }: GuidedPickingProps) {
  const router = useRouter();

  const [collected, setCollected] = useState<number[]>(stops.map(() => 0));
  const [justified, setJustified] = useState<Record<string, string>>({});
  const [showJustify, setShowJustify] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [finishingTask, setFinishingTask] = useState(false);
  const [pendingFinishTaskId, setPendingFinishTaskId] = useState<string | null>(
    null
  );
  const [finishError, setFinishError] = useState("");
  const reviewStorageKey = getCollectionReviewStorageKey(order.id, taskType);

  useEffect(() => {
    if (stops.length === 0) {
      router.replace(`/tarefas-designadas/${order.id}`);
    }
  }, [order.id, router, stops.length]);

  const isDone = (index: number) =>
    collected[index] >= stops[index].quantity || stops[index].id in justified;

  const currentIndex = stops.findIndex((_, index) => !isDone(index));
  const finished = currentIndex === -1;
  const current = finished ? null : stops[currentIndex];

  const totalUnits = stops.reduce((sum, stop) => sum + stop.quantity, 0);
  const collectedUnits = collected.reduce((sum, value) => sum + value, 0);
  const taskCode = `${taskType === "heavy" ? "P" : "L"}07`;

  useEffect(() => {
    if (
      stops.length === 0 ||
      !finished ||
      finishingTask ||
      pendingFinishTaskId ||
      finishError
    ) return;
    const reviewData: CollectionReviewData = { collected, justified };
    sessionStorage.setItem(reviewStorageKey, JSON.stringify(reviewData));
    notifyCollectionReviewUpdated();
    router.push(`/revisar-coleta/${order.id}?tipo=${taskType}`);
  }, [
    collected,
    finishError,
    finishingTask,
    finished,
    justified,
    order.id,
    pendingFinishTaskId,
    reviewStorageKey,
    router,
    stops,
    taskType,
  ]);

  // TODO(scanner): trocar este incremento pela leitura real do código (câmera/leitor).
  async function handleScan() {
    if (!current || finishingTask || pendingFinishTaskId) return;
    const nextCollected = collected.map((value, index) =>
      index === currentIndex ? value + 1 : value
    );
    setCollected(nextCollected);
    setShowJustify(false);
    setFinishError("");

    if (nextCollected[currentIndex] < current.quantity) return;

    setPendingFinishTaskId(current.id);
    setFinishingTask(true);
    try {
      await finishTasks([current.id]);
      setPendingFinishTaskId(null);
    } catch (error) {
      setFinishError(
        getErrorMessage(error, "Falha ao concluir tarefa. Tente novamente.")
      );
    } finally {
      setFinishingTask(false);
    }
  }

  function handleJustify(reason: string) {
    if (!current) return;
    const nextJustified = { ...justified, [current.id]: reason };
    setJustified(nextJustified);
    setShowJustify(false);
  }

  async function retryFinishTask() {
    if (!pendingFinishTaskId || finishingTask) return;
    setFinishingTask(true);
    setFinishError("");
    try {
      await finishTasks([pendingFinishTaskId]);
      setPendingFinishTaskId(null);
    } catch (error) {
      setFinishError(
        getErrorMessage(error, "Falha ao concluir tarefa. Tente novamente.")
      );
    } finally {
      setFinishingTask(false);
    }
  }

  const historyItems = stops
    .map((stop, index) => ({ stop, units: collected[index] }))
    .filter(({ stop, units }) => units > 0 || stop.id in justified);

  if (stops.length === 0) return null;

  return (
    <main className="flex w-full flex-1 flex-col px-4 pt-5 md:px-8 md:pt-8">
      {/* Título */}
      <div className="-mx-4 -mt-5 border-b border-[#e8e2d9] bg-[#faf8f5] px-4 py-4 md:-mx-8 md:-mt-8 md:px-8 md:py-6">
        <div className="flex items-center gap-3">
          <Link
            href={`/tarefas-designadas/${order.id}`}
            aria-label="Voltar para tarefas designadas"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e8e2d9] bg-white text-neutral-700 transition hover:bg-[#f3efe9]"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold md:text-2xl">Coleta guiada</h1>
            <p className="mt-1 text-sm text-neutral-500">
              Tarefa {taskCode} · Pedido #{order.id}
            </p>
          </div>
        </div>
      </div>

      {/* Progresso */}
      <section className="mt-4" aria-label="Progresso da coleta">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold">
            {finished
              ? "Abrindo resumo da coleta..."
              : `Endereço ${currentIndex + 1} de ${stops.length}`}
          </span>
          <span className="text-neutral-500">
            {collectedUnits} de {totalUnits} un. coletadas
          </span>
        </div>

        <ol className="mt-2 flex gap-1.5">
          {stops.map((stop, index) => (
            <li key={stop.id} className="flex-1">
              <div
                className={cn(
                  "h-1.5 rounded-full",
                  isDone(index) || index === currentIndex
                    ? "bg-orange"
                    : "bg-[#e8e2d9]"
                )}
              />
              <span
                className={cn(
                  "mt-1 block text-xs",
                  index === currentIndex
                    ? "font-semibold text-foreground"
                    : "text-neutral-500"
                )}
              >
                {stop.address}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {finishError && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <p>{finishError}</p>
          <Button
            type="button"
            variant="outline"
            onClick={retryFinishTask}
            disabled={finishingTask}
            className="h-10 rounded-xl bg-white"
          >
            {finishingTask ? "Concluindo tarefa..." : "Tentar novamente"}
          </Button>
        </div>
      )}

      {finished ? (
        <p role="status" className="mt-6 text-center text-sm text-neutral-500">
          {finishError
            ? "A tarefa precisa ser concluída para abrir o resumo."
            : finishingTask
              ? "Registrando tarefa concluída..."
              : "Abrindo o resumo da coleta..."}
        </p>
      ) : (
        current && (
          <div className="mt-4 space-y-4">
            {current.requiresForklift && (
              <div
                role="alert"
                className="flex gap-3 rounded-xl border border-orange/30 bg-warn-bg p-3"
              >
                <TriangleAlert className="mt-0.5 size-5 shrink-0 text-orange" />
                <div className="text-sm">
                  <p className="font-semibold text-warn-fg">
                    Veículo necessário
                  </p>
                  <p className="mt-0.5 text-xs text-warn-fg">
                    Use uma empilhadeira e um operador habilitado para
                    movimentar este item.
                  </p>
                </div>
              </div>
            )}

            {/* Endereço */}
            <section
              className="rounded-2xl bg-[#292524] p-5 text-white"
              aria-label="Endereço atual"
            >
              <p className="flex items-center gap-2 text-xs font-medium text-white/80">
                <MapPin className="size-4" />
                Vá até a prateleira
              </p>
              <p className="mt-3 text-6xl font-bold">{current.address}</p>
              {current.location && (
                <p className="mt-3 text-sm text-white/70">{current.location}</p>
              )}
            </section>

            {/* Item */}
            <Card className="gap-0 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#e8e2d9] bg-[#f3efe9]">
                  <Package className="size-6 text-neutral-700" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold">{current.name}</h2>
                  <p className="text-sm text-neutral-500">{current.detail}</p>
                </div>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3 border-t pt-3">
                <div>
                  <p className="text-sm text-neutral-500">
                    Quantidade neste endereço
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    Leia o código de cada unidade
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {collected[currentIndex]} de {current.quantity} lidas
                  </p>
                </div>
                <p className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold">{current.quantity}</span>
                  <span className="text-sm text-neutral-500">un.</span>
                </p>
              </div>
            </Card>

            {/* Ações secundárias */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                aria-expanded={showJustify}
                onClick={() => {
                  setShowJustify((value) => !value);
                  setShowHistory(false);
                }}
                className="h-11 rounded-xl bg-white font-semibold text-orange"
              >
                <MessageSquareWarning className="size-4" />
                Justificar
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-expanded={showHistory}
                onClick={() => {
                  setShowHistory((value) => !value);
                  setShowJustify(false);
                }}
                className="h-11 rounded-xl bg-white font-semibold text-orange"
              >
                <History className="size-4" />
                Histórico coletados
              </Button>
            </div>

            {showJustify && (
              <Card className="gap-2 rounded-2xl p-4 shadow-sm">
                <h3 className="text-sm font-semibold">
                  Por que não foi possível coletar?
                </h3>
                {justifyReasons.map((reason) => (
                  <Button
                    key={reason}
                    type="button"
                    variant="outline"
                    onClick={() => handleJustify(reason)}
                    className="h-10 justify-start rounded-xl bg-white"
                  >
                    {reason}
                  </Button>
                ))}
              </Card>
            )}
          </div>
        )
      )}

      {showHistory && (
        <Card className="mt-4 gap-2 rounded-2xl p-4 shadow-sm">
          <h3 className="text-sm font-semibold">Histórico coletados</h3>
          {historyItems.length === 0 ? (
            <p className="text-sm text-neutral-500">
              Nenhum item coletado ainda.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {historyItems.map(({ stop, units }) => (
                <li
                  key={stop.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span>
                    <span className="font-semibold">{stop.address}</span> ·{" "}
                    {stop.name}
                  </span>
                  <span className="text-right text-neutral-500">
                    {stop.id in justified
                      ? justified[stop.id]
                      : `${units}/${stop.quantity} un.`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {/* Rodapé fixo */}
      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-[#e8e2d9] bg-[#faf8f5]/95 px-4 pb-4 pt-3 backdrop-blur md:-mx-8 md:px-8">
        {!finished && (
          <>
            <p className="mb-2 text-center text-xs text-neutral-500">
              Confira o endereço antes de ler o código.
            </p>
            <Button
              type="button"
              onClick={handleScan}
              disabled={finishingTask || Boolean(pendingFinishTaskId)}
              className="h-12 w-full rounded-xl bg-orange text-base font-semibold text-white hover:bg-orange/90"
            >
              <ScanLine className="size-5" />
              {finishingTask ? "Concluindo tarefa..." : "Ler código"}
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
