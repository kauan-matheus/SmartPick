"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  History,
  LoaderCircle,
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
import { api } from "@/lib/api";
import { finishTasks } from "@/lib/tasks";
import { getErrorMessage } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface GuidedPickingProps {
  order: Order;
  taskType: TaskType;
  stops: PickingStop[];
}

export function GuidedPicking({ order, taskType, stops }: GuidedPickingProps) {
  const router = useRouter();

  const [collected, setCollected] = useState<number[]>(
    stops.map((stop) => (stop.completed ? stop.quantity : 0))
  );
  const [justified, setJustified] = useState<Record<string, string>>({});
  const [showJustify, setShowJustify] = useState(false);
  const [showConfirmJustification, setShowConfirmJustification] = useState(false);
  const [justificationText, setJustificationText] = useState("");
  const [sendingJustification, setSendingJustification] = useState(false);
  const [justificationError, setJustificationError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [finishingTask, setFinishingTask] = useState(false);
  const [pendingFinishTaskId, setPendingFinishTaskId] = useState<string | null>(
    null
  );
  const [finishError, setFinishError] = useState("");
  const [scanStatus, setScanStatus] = useState<
    "idle" | "scanning" | "read" | "task-completed"
  >("idle");
  const [scanFeedback, setScanFeedback] = useState<{
    name: string;
    unit: number;
    quantity: number;
  } | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reviewStorageKey = getCollectionReviewStorageKey(order.id, taskType);

  useEffect(
    () => () => {
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    },
    []
  );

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
  const otherTaskType = taskType === "light" ? "heavy" : "light";
  const otherGroupHasPendingTasks = (otherTaskType === "light" ? order.lightItems : order.heavyItems)
    .some((item) => !item.completed);

  const totalUnits = stops.reduce((sum, stop) => sum + stop.quantity, 0);
  const collectedUnits = collected.reduce((sum, value) => sum + value, 0);

  function showTaskCompletedFeedback() {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setScanStatus("task-completed");
  }

  useEffect(() => {
    if (
      stops.length === 0 ||
      !finished ||
      finishingTask ||
      pendingFinishTaskId ||
      finishError ||
      scanStatus !== "idle"
    ) return;
    if (otherGroupHasPendingTasks) {
      router.replace(`/coleta-guiada/${order.id}?tipo=${otherTaskType}`);
      return;
    }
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
    otherGroupHasPendingTasks,
    otherTaskType,
    pendingFinishTaskId,
    reviewStorageKey,
    router,
    scanStatus,
    stops,
    taskType,
  ]);

  // TODO(scanner): trocar este incremento pela leitura real do código (câmera/leitor).
  async function completeTask(taskId: string) {
    setPendingFinishTaskId(taskId);
    setFinishingTask(true);
    try {
      await finishTasks([taskId]);
      setPendingFinishTaskId(null);
    } catch (error) {
      setFinishError(
        getErrorMessage(error, "Falha ao concluir tarefa. Tente novamente.")
      );
    } finally {
      setFinishingTask(false);
    }
  }

  function handleScan() {
    if (
      !current ||
      finishingTask ||
      pendingFinishTaskId ||
      scanStatus !== "idle"
    ) return;

    const stop = current;
    const index = currentIndex;
    const nextUnit = collected[index] + 1;
    setScanStatus("scanning");
    setShowJustify(false);
    setFinishError("");

    scanTimerRef.current = setTimeout(() => {
      const nextCollected = collected.map((value, itemIndex) =>
        itemIndex === index ? nextUnit : value
      );
      setCollected(nextCollected);
      setScanFeedback({
        name: stop.name,
        unit: nextUnit,
        quantity: stop.quantity,
      });
      setScanStatus("read");

      if (nextUnit >= stop.quantity) {
        showTaskCompletedFeedback();
        void completeTask(stop.id);
      } else {
        feedbackTimerRef.current = setTimeout(() => {
          setScanStatus("idle");
        }, 1000);
      }
    }, 650);
  }

  async function handleJustify() {
    const justification = justificationText.trim();
    if (!current || scanStatus !== "idle" || !justification || sendingJustification) return;

    setSendingJustification(true);
    setJustificationError("");
    try {
      await api.post("/api/request", {
        justification,
        objective: 0,
        orderId: order.id,
      });
      router.replace(`/tarefas-designadas/${order.id}`);
    } catch (error) {
      setShowConfirmJustification(false);
      setJustificationError(
        getErrorMessage(error, "Nao foi possivel enviar a justificativa. Tente novamente.")
      );
    } finally {
      setSendingJustification(false);
    }
  }

  function handleAdvance() {
    if (scanStatus !== "task-completed" || finishError) return;
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    if (finished && otherGroupHasPendingTasks) {
      router.replace(`/coleta-guiada/${order.id}?tipo=${otherTaskType}`);
      return;
    }
    setScanStatus("idle");
    setScanFeedback(null);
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
              Grupo de tarefas {taskType === "heavy" ? "Pesadas" : "Leves"} · Pedido #{order.id}
            </p>
          </div>
        </div>
      </div>

      {/* Progresso */}
      <section className="mt-4" aria-label="Progresso da coleta">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold">
            {scanStatus === "task-completed"
              ? "Tarefa concluída · toque em Avançar"
              : finished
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
                  isDone(index) ||
                  (scanStatus !== "task-completed" && index === currentIndex)
                    ? "bg-orange"
                    : "bg-[#e8e2d9]"
                )}
              />
              <span
                className={cn(
                  "mt-1 block text-xs",
                  index === currentIndex && scanStatus !== "task-completed"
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

      {scanStatus === "task-completed" || finished ? (
        scanStatus === "task-completed" ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-6 flex items-center justify-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800"
          >
            <Check className="size-6 shrink-0" />
            <div>
              <p className="font-semibold">Tarefa concluída</p>
              <p className="mt-0.5 text-sm">
                Todos os codigos desta tarefa foram lidos.
              </p>
            </div>
          </div>
        ) : (
          <p role="status" className="mt-6 text-center text-sm text-neutral-500">
            {finishError
              ? "A tarefa precisa ser concluída para abrir o resumo."
              : finishingTask
                ? "Registrando tarefa concluída..."
                : "Abrindo o resumo da coleta..."}
          </p>
        )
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
            {scanStatus !== "idle" && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-center gap-3 rounded-2xl border p-3 ${
                  scanStatus === "scanning"
                    ? "border-orange/30 bg-orange-soft"
                    : "border-emerald-200 bg-emerald-50"
                }`}
              >
                <div
                  aria-hidden="true"
                  className="relative h-12 w-28 shrink-0 overflow-hidden rounded-lg border border-[#e8e2d9] bg-white px-2"
                >
                  <div className="flex h-full items-center justify-center gap-[3px]">
                    {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2].map(
                      (width, index) => (
                        <span
                          key={index}
                          className="h-7 bg-neutral-900"
                          style={{ width }}
                        />
                      )
                    )}
                  </div>
                  {scanStatus === "scanning" && (
                    <span className="barcode-scan-beam absolute inset-x-1 top-0 h-0.5 rounded-full bg-orange shadow-[0_0_8px_2px_#e8790c]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {scanStatus === "scanning"
                      ? "Lendo código de barras..."
                      : "Código reconhecido"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-neutral-600">
                    {scanStatus === "scanning"
                      ? "Aproxime o código do leitor."
                      : `${scanFeedback?.name} · unidade ${scanFeedback?.unit} de ${scanFeedback?.quantity}`}
                  </p>
                </div>
                {scanStatus !== "scanning" && (
                  <Check className="size-5 shrink-0 text-emerald-700" />
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                aria-expanded={showJustify}
                disabled={scanStatus !== "idle"}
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
                disabled={scanStatus !== "idle"}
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
                <h3 className="text-sm font-semibold">Justificativa</h3>
                <textarea
                  value={justificationText}
                  onChange={(event) => setJustificationText(event.target.value)}
                  placeholder="Descreva por que a coleta nao pode ser realizada"
                  rows={3}
                  maxLength={1000}
                  disabled={sendingJustification}
                  className="w-full resize-y rounded-xl border border-[#e8e2d9] bg-white p-3 text-sm outline-none placeholder:text-neutral-400 focus:border-orange focus:ring-2 focus:ring-orange/20"
                />
                {justificationError && (
                  <p role="alert" className="text-sm text-red-700">{justificationError}</p>
                )}
                <Button
                  type="button"
                  onClick={() => setShowConfirmJustification(true)}
                  disabled={!justificationText.trim() || sendingJustification}
                  className="h-10 rounded-xl bg-orange font-semibold text-white hover:bg-orange/90"
                >
                  {sendingJustification && <LoaderCircle className="size-4 animate-spin" />}
                  {sendingJustification ? "Enviando..." : "Enviar justificativa"}
                </Button>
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
        {scanStatus === "task-completed" ? (
          <Button
            type="button"
            onClick={handleAdvance}
            disabled={Boolean(finishError) || finishingTask || Boolean(pendingFinishTaskId)}
            className="h-12 w-full rounded-xl bg-orange text-base font-semibold text-white hover:bg-orange/90"
          >
            {finishingTask || pendingFinishTaskId
              ? <LoaderCircle className="size-5 animate-spin" />
              : <ArrowRight className="size-5" />}
            {finishingTask || pendingFinishTaskId ? "Salvando tarefa..." : "Avan\u00e7ar"}
          </Button>
        ) : !finished && (
          <>
            <p className="mb-2 text-center text-xs text-neutral-500">
              Confira o endereço antes de ler o código.
            </p>
            <Button
              type="button"
              onClick={handleScan}
              disabled={
                finishingTask ||
                Boolean(pendingFinishTaskId) ||
                scanStatus !== "idle"
              }
              className="h-12 w-full rounded-xl bg-orange text-base font-semibold text-white hover:bg-orange/90"
            >
              <ScanLine className="size-5" />
              {finishingTask
                ? "Concluindo tarefa..."
                : scanStatus === "scanning"
                  ? "Lendo código..."
                  : scanStatus === "read"
                    ? "Código lido"
                    : "Ler código"}
            </Button>
          </>
        )}
      </div>

      {showConfirmJustification && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !sendingJustification) {
              setShowConfirmJustification(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-justification-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2 id="confirm-justification-title" className="text-lg font-semibold">
              Tem certeza?
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              A justificativa será enviada ao gestor como uma solicitação de cancelamento do pedido. A coleta ficará bloqueada enquanto ela estiver em análise.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={sendingJustification}
                onClick={() => setShowConfirmJustification(false)}
                className="h-11 rounded-xl bg-white"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={sendingJustification}
                onClick={() => void handleJustify()}
                className="h-11 rounded-xl bg-orange font-semibold text-white hover:bg-orange/90"
              >
                {sendingJustification && <LoaderCircle className="size-4 animate-spin" />}
                {sendingJustification ? "Enviando..." : "Confirmar solicitação"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
