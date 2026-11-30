"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,

  Forklift,
  Package,
  PackageOpen,

} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Order } from "@/lib/orders";

interface AssignedTaskDetailsProps {
  order: Order;
}

type TaskType = "light" | "heavy";

export function AssignedTaskDetails({ order }: AssignedTaskDetailsProps) {
  const router = useRouter();
  const [selectedTaskType, setSelectedTaskType] = useState<TaskType | null>(null);
  const completed = order.status === "concluido";
  const canceled = order.status === "cancelado";
  const underReview = order.status === "em_verificacao";
  const showAllTasks = completed || underReview || canceled;
  const lightHasPendingTasks = order.lightItems.some((item) => !item.completed);
  const heavyHasPendingTasks = order.heavyItems.some((item) => !item.completed);
  const reviewTaskType = order.lightItems.length > 0 ? "light" : "heavy";
  const selectedGroupCompleted = selectedTaskType === "light"
    ? !lightHasPendingTasks
    : selectedTaskType === "heavy"
      ? !heavyHasPendingTasks
      : false;
  const nextPendingTaskType = selectedGroupCompleted && selectedTaskType === "light" && heavyHasPendingTasks
    ? "heavy"
    : selectedGroupCompleted && selectedTaskType === "heavy" && lightHasPendingTasks
      ? "light"
      : null;
  const statusLabel = underReview
    ? "Em an\u00e1lise"
    : canceled
      ? "Cancelado"
    : completed
      ? "Conclu\u00edda"
      : order.status === "em_progresso"
        ? "Em progresso"
        : "N\u00e3o iniciada";

  function handleSelectedTaskAction() {
    if (completed) {
      router.push(`/revisar-coleta/${order.id}?tipo=${reviewTaskType}`);
      return;
    }
    if (!selectedTaskType) return;
    if (selectedGroupCompleted && nextPendingTaskType) {
      router.push(`/coleta-guiada/${order.id}?tipo=${nextPendingTaskType}`);
      return;
    }
    if (selectedGroupCompleted) {
      router.push(`/revisar-coleta/${order.id}?tipo=${selectedTaskType}`);
      return;
    }
    router.push(`/coleta-guiada/${order.id}?tipo=${selectedTaskType}`);
  }

  return (
    <main className="w-full flex-1 px-3 pb-8 pt-4 sm:px-4 sm:pb-10 sm:pt-5 md:px-8 md:pt-8">
      <div className="-mx-3 -mt-4 border-b border-[#e8e2d9] bg-[#faf8f5] px-3 py-3 sm:-mx-4 sm:-mt-5 sm:px-4 sm:py-4 md:-mx-8 md:-mt-8 md:px-8 md:py-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Voltar para pedidos"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e8e2d9] bg-white text-neutral-700 transition hover:bg-[#f3efe9]"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-[clamp(1.125rem,3.2vw,1.5rem)] font-semibold">
              Tarefas designadas
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Sua fila de trabalho
            </p>
          </div>
        </div>
      </div>

      <section className="mt-4 sm:mt-5" aria-labelledby="order-summary-title">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="order-summary-title" className="font-semibold">
              Pedido #{order.id}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {order.category} · {statusLabel}
            </p>
          </div>
          <Package className="mt-1 size-5 shrink-0 text-orange" />
        </div>
      </section>

      {underReview && (
        <Card className="mt-4 gap-2 rounded-2xl border-amber-200 bg-amber-50 p-4 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-amber-900">
            <span className="size-2 rounded-full bg-amber-500" />
            Pedido em análise
          </div>
          <p className="text-sm text-amber-900">
            A coleta está bloqueada até o gestor analisar a solicitação.
          </p>
          <div className="rounded-xl bg-white/80 p-3 text-sm text-neutral-700">
            <p className="text-xs font-semibold text-neutral-500">Justificativa</p>
            <p className="mt-1 whitespace-pre-wrap">{order.cancellationJustification}</p>
          </div>
        </Card>
      )}

      {canceled && (
        <Card className="mt-4 gap-2 rounded-2xl border-red-200 bg-red-50 p-4 shadow-sm">
          <p className="font-semibold text-red-800">Pedido cancelado</p>
          <p className="text-sm text-red-800">A coleta não pode ser iniciada porque este pedido foi cancelado.</p>
        </Card>
      )}

      <section className="mt-5 sm:mt-6" aria-labelledby="task-type-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="task-type-title"
            className="min-w-0 flex-1 text-[clamp(0.9rem,2.8vw,1rem)] font-semibold"
          >
            {underReview
              ? "Pedido em an\u00e1lise"
              : showAllTasks
                ? "Todas as tarefas do pedido"
                : completed
                  ? "Selecione um grupo para revisar a coleta"
                  : "Selecione uma tarefa para come\u00e7ar a coleta"}
          </h2>
          <Badge
            variant="secondary"
            className={`shrink-0 ${
              order.status === "alerta"
                ? "bg-warn-bg text-warn-fg"
                : "bg-muted-bg text-neutral-600"
            }`}
          >
            {order.status === "alerta" ? "Prioridade alta" : "Prioridade normal"}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            aria-pressed={selectedTaskType === "light"}
            disabled={completed || underReview || canceled || order.lightTasks === 0 || !lightHasPendingTasks}
            onClick={() => setSelectedTaskType("light")}
            className={`h-auto min-h-28 flex-col items-start justify-between rounded-2xl p-3 text-left whitespace-normal sm:min-h-32 sm:p-4 ${
              selectedTaskType === "light"
                ? "border-orange bg-orange-soft text-foreground"
                : "bg-white"
            }`}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <PackageOpen className="size-5 text-orange" />
              {selectedTaskType === "light" && <Check className="size-4 text-orange" />}
            </span>
            <span>
              <span className="block text-[clamp(1.5rem,4vw,2rem)] font-bold">{order.lightTasks}</span>
              <span className="mt-1 block text-sm font-semibold">Tarefas leves</span>
              <span className="mt-1 block text-xs text-neutral-500">
                {order.lightTasks === 0
                  ? "Não é possível selecionar: não existem tarefas."
                  : completed || !lightHasPendingTasks
                    ? "Todas as tarefas deste grupo foram concluidas."
                    : selectedTaskType === "light"
                    ? "Selecionada"
                    : "Toque para selecionar"}
              </span>
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            aria-pressed={selectedTaskType === "heavy"}
            disabled={completed || underReview || canceled || order.heavyTasks === 0 || !heavyHasPendingTasks}
            onClick={() => setSelectedTaskType("heavy")}
            className={`h-auto min-h-28 flex-col items-start justify-between rounded-2xl p-3 text-left whitespace-normal sm:min-h-32 sm:p-4 ${
              selectedTaskType === "heavy"
                ? "border-orange bg-orange-soft text-foreground"
                : "bg-white"
            }`}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <Forklift className="size-5 text-orange" />
              {selectedTaskType === "heavy" && <Check className="size-4 text-orange" />}
            </span>
            <span>
              <span className="block text-[clamp(1.5rem,4vw,2rem)] font-bold">{order.heavyTasks}</span>
              <span className="mt-1 block text-sm font-semibold">Tarefas pesadas</span>
              <span className="mt-1 block text-xs text-neutral-500">
                {order.heavyTasks === 0
                  ? "Não é possível selecionar: não existem tarefas."
                  : completed || !heavyHasPendingTasks
                    ? "Todas as tarefas deste grupo foram concluidas."
                    : selectedTaskType === "heavy"
                    ? "Selecionada"
                    : "Toque para selecionar"}
              </span>
            </span>
          </Button>
        </div>

        {selectedTaskType === "heavy" && (
          <Badge
            variant="secondary"
            className="mt-3 h-auto w-full justify-start rounded-lg bg-warn-bg px-3 py-2 text-left whitespace-normal text-warn-fg"
          >
            Será necessário o uso de uma empilhadeira para este tipo de Tarefa!
          </Badge>
        )}

        <Card className="mt-4 gap-0 rounded-2xl p-3 shadow-sm sm:p-4">
          {selectedTaskType || showAllTasks ? (
            <>
              {(() => {
                const lightItems = order.lightItems.map((item) => ({
                  ...item,
                  taskGroup: "Leve",
                }));
                const heavyItems = order.heavyItems.map((item) => ({
                  ...item,
                  taskGroup: "Pesada",
                }));
                const items = showAllTasks
                  ? [...lightItems, ...heavyItems]
                  : selectedTaskType === "light"
                    ? lightItems
                    : heavyItems;
                const unitCount = showAllTasks
                  ? order.units
                  : selectedTaskType === "light"
                    ? order.lightTasks
                    : order.heavyTasks;
                const completedCount = items.filter((item) => item.completed).length;

                return (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold">
                        {showAllTasks
                          ? "Resumo de todas as tarefas"
                          : `Resumo da coleta ${selectedTaskType === "light" ? "leve" : "pesada"}`}
                      </h3>
                      <span className="shrink-0 text-xs text-neutral-500">
                        {items.length} {items.length === 1 ? "item" : "itens"} · {unitCount} un.
                        {completedCount > 0 && (
                          <span className="mt-1 block text-right font-medium text-emerald-700">
                            {completedCount} de {items.length} concluídas
                          </span>
                        )}
                      </span>
                    </div>
                    {items.length === 0 ? (
                      <p className="mt-3 text-sm text-neutral-500">
                        Nao existem tarefas neste grupo.
                      </p>
                    ) : (
                      <ul className="mt-3 max-h-56 divide-y overflow-y-auto border-t text-sm">
                        {items.map((item) => (
                          <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                            <span className="min-w-0">
                              <span className="block break-words font-medium">{item.name}</span>
                              {showAllTasks && (
                                <span className="mt-0.5 block text-xs text-neutral-500">
                                  Tarefa {item.taskGroup.toLowerCase()}
                                </span>
                              )}
                              {item.detail && (
                                <span className="mt-0.5 block break-words text-xs text-neutral-500">
                                  {item.detail}
                                </span>
                              )}
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              <span className="font-semibold">{item.quantity} un.</span>
                              {item.completed && (
                                <Badge
                                  variant="secondary"
                                  className="gap-1 bg-emerald-50 text-emerald-700"
                                >
                                  <Check className="size-3" />
                                  Concluída
                                </Badge>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                );
              })()}
            </>
          ) : (
            <p className="py-2 text-sm text-neutral-500">
              {completed
                ? "Selecione um grupo para ver a revisao da coleta."
                : "Selecione um grupo para ver os itens da coleta."}
            </p>
          )}
        </Card>

        <Button
          type="button"
          disabled={underReview || canceled || (!completed && selectedTaskType === null)}
          onClick={handleSelectedTaskAction}
          className="mt-4 h-12 w-full rounded-xl bg-orange text-base font-semibold text-white hover:bg-orange/90"
        >
          {completed ? (
            <>
              <Eye className="size-5" />
              {"Ver revis\u00e3o da coleta"}
            </>
          ) : selectedGroupCompleted && nextPendingTaskType ? (
            <>
              <ArrowRight className="size-5" />
              {`Iniciar grupo ${nextPendingTaskType === "heavy" ? "pesado" : "leve"}`}
            </>
          ) : selectedGroupCompleted ? (
            <>
              <Eye className="size-5" />
              {"Ver revis\u00e3o da coleta"}
            
            </>
          ) : underReview ? (
            <span>{"Pedido em an\u00e1lise"}</span>
          ) : canceled ? (
            <span>Pedido cancelado</span>
          ) : (
            <>
              <ArrowRight className="size-5" />
              Iniciar coleta
            </>
          )}
        </Button>
      </section>
    </main>
  );
}
