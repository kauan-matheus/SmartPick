"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownWideNarrow,
  CalendarDays,
  Check,
  Eye,
  LoaderCircle,
  Package,
  Plus,
  Search,
  Trash2,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import Image from "next/image";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/lib/auth";
import { getOrders, type Order } from "@/lib/orders";
import { getPickingPlan, type PickingPlan, type TaskType } from "@/lib/picking";

interface ApiProduct {
  id: string;
  name: string;
  access: number | string;
}

interface ApiHistoricTask {
  event: number | string;
  creationDate: string;
  taskId: string;
  userId: string;
}

interface ApiUser {
  id: string;
  nome: string;
}

interface OrderTaskForm {
  productId: string;
  quantity: string;
}

type SortBy = "pickup-asc" | "pickup-desc" | "category" | "recipient";
type StatusFilter = "all" | "pending" | "completed" | "overdue" | "due-soon";

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendentes" },
  { value: "completed", label: "Concluídos" },
  { value: "overdue", label: "Atrasados" },
  { value: "due-soon", label: "Vencem em 24 h" },
];

function getStatusFilter(value?: string): StatusFilter {
  return statusFilters.find((filter) => filter.value === value)?.value ?? "all";
}

interface RouteDetailsState {
  order: Order;
  taskTypes: TaskType[];
  plan: PickingPlan | null;
}

const emptyOrderForm = {
  description: "",
  destinatario: "",
  transportadora: "",
  dataColeta: "",
};

const fieldClassName =
  "h-11 rounded-xl border-[#e8e2d9] bg-white focus-visible:border-orange focus-visible:ring-orange/20";

function getStatusLabel(status: Order["status"]) {
  switch (status) {
    case "concluido":
      return "Concluído";
    case "em_progresso":
      return "Em progresso";
    case "em_verificacao":
      return "Em an\u00e1lise";
    case "cancelado":
      return "Cancelado";
    case "alerta":
      return "Alerta de prazo";
    default:
      return "Aguardando";
  }
}

function getStatusClass(status: Order["status"]) {
  switch (status) {
    case "concluido":
      return "bg-green-100 text-green-700";
    case "em_progresso":
      return "bg-orange-soft text-orange";
    case "em_verificacao":
      return "bg-amber-100 text-amber-800";
    case "cancelado":
      return "bg-red-100 text-red-700";
    case "alerta":
      return "bg-warn-bg text-warn-fg";
    default:
      return "bg-muted-bg text-neutral-600";
  }
}

function formatDateTime(value: number) {
  if (!Number.isFinite(value)) return "Data não informada";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function parseRouteTime(value: string) {
  const parts = value.trim().split(":").map(Number);
  if (parts.length < 1 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

function formatRouteTime(seconds: number) {
  const wholeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;
  return minutes === 0 ? `${remainingSeconds} s` : `${minutes} min ${remainingSeconds} s`;
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[#faf8f5] p-4 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar"
            className="size-9 rounded-full"
          >
            <X className="size-4" />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function ManagerOrdersScreen({
  initialStatusFilter,
}: {
  initialStatusFilter?: string;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [usersById, setUsersById] = useState<Record<string, string>>({});
  const [finishersByTaskId, setFinishersByTaskId] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    getStatusFilter(initialStatusFilter),
  );
  const [loadedAt, setLoadedAt] = useState(0);
  const [sortBy, setSortBy] = useState<SortBy>("pickup-asc");
  const [createOpen, setCreateOpen] = useState(false);
  const [viewOrder, setViewOrder] = useState<Order | null>(null);
  const [routeDetails, setRouteDetails] = useState<RouteDetailsState | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [deleteOrder, setDeleteOrder] = useState<Order | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState(emptyOrderForm);
  const [taskForms, setTaskForms] = useState<OrderTaskForm[]>([
    { productId: "", quantity: "1" },
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [orderData, productResponse, historyResponse, usersResponse] = await Promise.all([
        getOrders(),
        api.get<ApiProduct[]>("/api/Product"),
        api.get<ApiHistoricTask[]>("/api/Historic/HistoricoTarefas"),
        api.get<ApiUser[]>("/api/User"),
      ]);
      setOrders(orderData);
      setLoadedAt(Date.now());
      setProducts(productResponse.data);
      setUsersById(
        Object.fromEntries(usersResponse.data.map((user) => [user.id.toLowerCase(), user.nome])),
      );

      const finishedHistory = historyResponse.data
        .filter((entry) => String(entry.event).trim().toUpperCase() === "TASKFINISHED" || String(entry.event) === "4")
        .sort((first, second) => {
          const firstDate = Date.parse(first.creationDate);
          const secondDate = Date.parse(second.creationDate);
          return Number.isFinite(firstDate) && Number.isFinite(secondDate)
            ? secondDate - firstDate
            : 0;
        });
      const finishers: Record<string, string> = {};
      for (const entry of finishedHistory) {
        const taskId = entry.taskId.toLowerCase();
        if (!(taskId in finishers)) finishers[taskId] = entry.userId.toLowerCase();
      }
      setFinishersByTaskId(finishers);
    } catch (error) {
      setLoadError(
        getErrorMessage(error, "Não foi possível carregar os pedidos."),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const visibleOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
    const now = loadedAt;
    return orders
      .filter((order) => {
        const isPending =
          order.status !== "concluido" && order.status !== "cancelado";
        if (statusFilter === "pending") return isPending;
        if (statusFilter === "completed") return order.status === "concluido";
        if (statusFilter === "overdue") {
          return isPending && order.pickupAt < now;
        }
        if (statusFilter === "due-soon") {
          return (
            isPending &&
            order.pickupAt >= now &&
            order.pickupAt <= now + 24 * 60 * 60 * 1000
          );
        }
        return true;
      })
      .filter((order) =>
        [order.id, order.category, order.recipient, order.carrier]
          .join(" ")
          .toLocaleLowerCase("pt-BR")
          .includes(normalizedQuery),
      )
      .sort((first, second) => {
        switch (sortBy) {
          case "pickup-desc":
            return second.pickupAt - first.pickupAt;
          case "category":
            return first.category.localeCompare(second.category, "pt-BR");
          case "recipient":
            return first.recipient.localeCompare(second.recipient, "pt-BR");
          default:
            return first.pickupAt - second.pickupAt;
        }
      });
  }, [loadedAt, orders, query, sortBy, statusFilter]);

  function closeCreate() {
    setCreateOpen(false);
    setForm(emptyOrderForm);
    setTaskForms([{ productId: "", quantity: "1" }]);
    setFormError("");
  }

  function updateTaskForm(index: number, update: Partial<OrderTaskForm>) {
    setTaskForms((current) =>
      current.map((task, taskIndex) =>
        taskIndex === index ? { ...task, ...update } : task,
      ),
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!form.description.trim() || !form.destinatario.trim() || !form.transportadora.trim() || !form.dataColeta) {
      setFormError("Preencha todos os dados do pedido.");
      return;
    }

    if (taskForms.some((task) => !task.productId || !Number.isInteger(Number(task.quantity)) || Number(task.quantity) < 1)) {
      setFormError("Escolha um produto e informe uma quantidade válida para cada tarefa.");
      return;
    }

    if (new Set(taskForms.map((task) => task.productId)).size !== taskForms.length) {
      setFormError("Cada produto pode aparecer uma única vez no pedido.");
      return;
    }

    setSaving(true);
    try {
      await api.post("/api/Order", {
        description: form.description.trim(),
        destinatario: form.destinatario.trim(),
        transportadora: form.transportadora.trim(),
        dataColeta: new Date(form.dataColeta).toISOString(),
        tasks: taskForms.map((task) => ({
          description:
            products.find((product) => product.id === task.productId)?.name ?? "Produto",
          quantity: Number(task.quantity),
          productId: task.productId,
        })),
      });
      closeCreate();
      setNotice("Pedido criado com sucesso.");
      await loadData();
    } catch (error) {
      setFormError(getErrorMessage(error, "Não foi possível criar o pedido."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteOrder || saving) return;
    setSaving(true);
    setActionError("");
    try {
      await api.delete(`/api/Order/${encodeURIComponent(deleteOrder.id)}`);
      setDeleteOrder(null);
      setNotice(`Pedido #${deleteOrder.id} excluído.`);
      await loadData();
    } catch (error) {
      setActionError(getErrorMessage(error, "Não foi possível excluir o pedido."));
    } finally {
      setSaving(false);
    }
  }

  function addTaskRow() {
    setTaskForms((current) => [...current, { productId: "", quantity: "1" }]);
  }

  function removeTaskRow(index: number) {
    setTaskForms((current) => current.filter((_, taskIndex) => taskIndex !== index));
  }

  async function openRouteDetails(order: Order, taskTypes: TaskType[]) {
    setRouteDetails({ order, taskTypes, plan: null });
    setRouteLoading(true);
    setRouteError("");
    try {
      const plan = await getPickingPlan(order);
      setRouteDetails({ order, taskTypes, plan });
    } catch (error) {
      setRouteError(getErrorMessage(error, "Não foi possível carregar os detalhes da rota."));
    } finally {
      setRouteLoading(false);
    }
  }

  const selectedProducts = taskForms.map((task) => task.productId).filter(Boolean);
  const completedRouteTaskTypes: TaskType[] = viewOrder
    ? [
        ...(viewOrder.lightItems.length > 0 && viewOrder.lightItems.every((item) => item.completed) ? ["light" as const] : []),
        ...(viewOrder.heavyItems.length > 0 && viewOrder.heavyItems.every((item) => item.completed) ? ["heavy" as const] : []),
      ]
    : [];
  const routeGroups = routeDetails?.plan
    ? routeDetails.taskTypes.map((taskType) => ({
        taskType,
        title: taskType === "light" ? "Tarefas leves" : "Tarefas pesadas",
        stops: routeDetails.plan![taskType],
      }))
    : [];
  const routeBestSeconds = routeDetails?.plan ? parseRouteTime(routeDetails.plan.bestTime) : null;
  const routeRandomSeconds = routeDetails?.plan ? parseRouteTime(routeDetails.plan.randomTime) : null;
  const routeTimeDifference = routeBestSeconds !== null && routeRandomSeconds !== null
    ? routeRandomSeconds - routeBestSeconds
    : null;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-orange">Área do gestor</p>
          <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Pedidos</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Pesquise, ordene e gerencie os pedidos da operação.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setActionError("");
            setCreateOpen(true);
          }}
          className="h-11 rounded-xl bg-orange px-4 font-semibold text-white hover:bg-orange/90"
        >
          <Plus className="size-4" />
          Criar pedido
        </Button>
      </div>

      {notice && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Fechar aviso">
            <X className="size-4" />
          </button>
        </div>
      )}

      {actionError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </p>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por pedido, categoria, destinatário ou transportadora"
            aria-label="Pesquisar pedidos"
            className={`${fieldClassName} pl-10`}
          />
        </div>
        <label className="relative flex items-center gap-2 rounded-xl border border-[#e8e2d9] bg-white px-3">
          <ArrowDownWideNarrow className="size-4 shrink-0 text-neutral-500" />
          <span className="sr-only">Ordenar pedidos</span>
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortBy)}
            className="h-11 min-w-0 flex-1 appearance-none border-0 bg-transparent text-sm outline-none focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
          >
            <option value="pickup-asc">Coleta mais próxima</option>
            <option value="pickup-desc">Coleta mais distante</option>
            <option value="category">Categoria</option>
            <option value="recipient">Destinatário</option>
          </select>
        </label>
      </div>

      <div
        role="group"
        aria-label="Filtrar pedidos por situação"
        className="mt-4 flex gap-2 overflow-x-auto pb-1"
      >
        {statusFilters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={statusFilter === filter.value}
            onClick={() => setStatusFilter(filter.value)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange ${
              statusFilter === filter.value
                ? "border-orange bg-orange-soft text-orange"
                : "border-[#e8e2d9] bg-white text-neutral-600 hover:bg-[#f7f4ef]"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-neutral-500">
        <span>
          {visibleOrders.length}{" "}
          {statusFilter === "pending"
            ? "pedidos pendentes"
            : statusFilter === "completed"
              ? "pedidos concluídos"
              : statusFilter === "overdue"
                ? "pedidos atrasados"
                : statusFilter === "due-soon"
                  ? "pedidos vencendo em 24 h"
                  : "pedidos"}
        </span>
      </div>

      {loading ? (
        <p className="mt-10 flex items-center justify-center gap-2 text-sm text-neutral-500">
          <LoaderCircle className="size-4 animate-spin" /> Carregando pedidos...
        </p>
      ) : loadError ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p role="alert">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void loadData()} className="mt-3 rounded-xl bg-white">
            Tentar novamente
          </Button>
        </div>
      ) : visibleOrders.length === 0 ? (
        <p className="mt-10 text-center text-sm text-neutral-500">
          {orders.length === 0 ? "Não há pedidos para exibir." : "Nenhum pedido corresponde à pesquisa."}
        </p>
      ) : (
        <div className="mt-3 grid gap-3">
          {visibleOrders.map((order) => (
            <Card key={order.id} className="gap-0 rounded-2xl p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all text-xs text-neutral-500">Pedido #{order.id}</span>
                    <Badge variant="secondary" className={getStatusClass(order.status)}>
                      {getStatusLabel(order.status)}
                    </Badge>
                  </div>
                  <h2 className="mt-2 break-words text-lg font-semibold">{order.category}</h2>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <div className="flex items-center gap-2 text-neutral-600">
                      <UserRound className="size-4 shrink-0 text-neutral-400" />
                      <span className="truncate">{order.recipient}</span>
                    </div>
                    <div className="flex items-center gap-2 text-neutral-600">
                      <Truck className="size-4 shrink-0 text-neutral-400" />
                      <span className="truncate">{order.carrier}</span>
                    </div>
                    <div className="flex items-center gap-2 text-neutral-600">
                      <CalendarDays className="size-4 shrink-0 text-neutral-400" />
                      <span>{formatDateTime(order.pickupAt)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-neutral-600">
                      <Package className="size-4 shrink-0 text-neutral-400" />
                      <span>{order.units} unidades</span>
                    </div>
                  </dl>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setViewOrder(order)} className="rounded-xl bg-white px-2 sm:px-3">
                    <Eye className="size-4" /> <span>Ver</span>
                  </Button>
                  <Button type="button" variant="destructive" onClick={() => { setActionError(""); setDeleteOrder(order); }} className="rounded-xl px-2 sm:px-3">
                    <Trash2 className="size-4" /> <span>Excluir</span>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {createOpen && (
        <Modal title="Criar pedido" onClose={closeCreate}>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">
                Categoria / descrição
                <Input required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={fieldClassName} />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Destinatário
                <Input required value={form.destinatario} onChange={(event) => setForm({ ...form, destinatario: event.target.value })} className={fieldClassName} />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Transportadora
                <Input required value={form.transportadora} onChange={(event) => setForm({ ...form, transportadora: event.target.value })} className={fieldClassName} />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Data e horário da coleta
                <Input required type="datetime-local" value={form.dataColeta} onChange={(event) => setForm({ ...form, dataColeta: event.target.value })} className={fieldClassName} />
              </label>
            </div>

            <div className="border-t border-[#e8e2d9] pt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Tarefas do pedido</h3>
                  <p className="mt-0.5 text-xs text-neutral-500">Selecione produtos cadastrados e informe as quantidades.</p>
                </div>
                <Button type="button" variant="outline" onClick={addTaskRow} className="rounded-xl bg-white">
                  <Plus className="size-4" /> Adicionar
                </Button>
              </div>
              <div className="space-y-3">
                {taskForms.map((task, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-[#e8e2d9] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_7rem_2.5rem]">
                    <label className="space-y-1 text-xs font-medium text-neutral-600">
                      Produto
                      <select
                        required
                        value={task.productId}
                        onChange={(event) => updateTaskForm(index, { productId: event.target.value })}
                        className="h-10 w-full rounded-lg border border-[#e8e2d9] bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange/30"
                      >
                        <option value="">Selecione um produto</option>
                        {products.map((product) => (
                          <option
                            key={product.id}
                            value={product.id}
                            disabled={selectedProducts.includes(product.id) && task.productId !== product.id}
                          >
                            {product.name} · {Number(product.access) === 1 || product.access === "HEAVY" ? "Pesado" : "Leve"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium text-neutral-600">
                      Quantidade
                      <Input required min={1} step={1} type="number" value={task.quantity} onChange={(event) => updateTaskForm(index, { quantity: event.target.value })} className="h-10 rounded-lg" />
                    </label>
                    <div className="flex items-end">
                      <Button type="button" variant="ghost" size="icon" disabled={taskForms.length === 1} onClick={() => removeTaskRow(index)} aria-label="Remover tarefa" className="size-10 rounded-lg text-red-600">
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {formError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
            <div className="flex flex-col-reverse gap-2 border-t border-[#e8e2d9] pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={closeCreate} disabled={saving} className="h-11 rounded-xl bg-white">Cancelar</Button>
              <Button type="submit" disabled={saving || products.length === 0} className="h-11 rounded-xl bg-orange px-5 font-semibold text-white hover:bg-orange/90">
                {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                {saving ? "Criando..." : "Criar pedido"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {viewOrder && (
        <Modal title={`Pedido #${viewOrder.id}`} onClose={() => setViewOrder(null)}>
          <div className="space-y-4">
            <div className="grid gap-3 rounded-2xl border border-[#e8e2d9] bg-white p-4 text-sm sm:grid-cols-2">
              <div><p className="text-xs text-neutral-500">Categoria</p><p className="mt-1 font-medium">{viewOrder.category}</p></div>
              <div><p className="text-xs text-neutral-500">Status</p><p className="mt-1 font-medium">{getStatusLabel(viewOrder.status)}</p></div>
              <div><p className="text-xs text-neutral-500">Destinatário</p><p className="mt-1 font-medium">{viewOrder.recipient}</p></div>
              <div><p className="text-xs text-neutral-500">Transportadora</p><p className="mt-1 font-medium">{viewOrder.carrier}</p></div>
              <div><p className="text-xs text-neutral-500">Coleta</p><p className="mt-1 font-medium">{formatDateTime(viewOrder.pickupAt)}</p></div>
              <div><p className="text-xs text-neutral-500">Unidades</p><p className="mt-1 font-medium">{viewOrder.units}</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { title: "Tarefas leves", taskType: "light" as const, items: viewOrder.lightItems },
                { title: "Tarefas pesadas", taskType: "heavy" as const, items: viewOrder.heavyItems },
              ].map((group) => (
                <Card key={group.title} className="gap-0 rounded-2xl p-4 shadow-none">
                  <h3 className="font-semibold">{group.title}</h3>
                  {group.items.length === 0 ? (
                    <p className="mt-3 text-sm text-neutral-500">Nenhuma tarefa.</p>
                  ) : (
                    <ul className="mt-2 divide-y text-sm">
                      {group.items.map((item) => (
                        <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                          <span className="min-w-0"><span className="block break-words font-medium">{item.name}</span>{item.detail && <span className="mt-0.5 block text-xs text-neutral-500">{item.detail}</span>}</span>
                          <span className="shrink-0 text-right">
                            <span className="block font-semibold">{item.quantity} un.</span>
                            <span className={`mt-1 block text-xs ${item.completed ? "text-emerald-700" : "text-neutral-500"}`}>
                              {item.completed ? "Conclu\u00edda" : "Pendente"}
                            </span>
                            {item.completed && (
                              <span className="mt-1 block max-w-48 text-xs text-neutral-500">
                                {"Respons\u00e1vel: "}{usersById[finishersByTaskId[item.id.toLowerCase()]] ?? "Funcion\u00e1rio n\u00e3o identificado"}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              ))}
            </div>
            <div className="flex justify-between gap-2 border-t border-[#e8e2d9] pt-4">
              {completedRouteTaskTypes.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void openRouteDetails(viewOrder, completedRouteTaskTypes)}
                  disabled={routeLoading}
                  className="h-11 rounded-xl border-orange/30 bg-orange-soft text-orange hover:bg-orange/15 hover:text-orange"
                >
                  <Eye className="size-4" /> Ver detalhes da rota
                </Button>
              )}
              <Button type="button" onClick={() => setViewOrder(null)} className="ml-auto h-11 rounded-xl bg-orange px-5 text-white hover:bg-orange/90">Fechar</Button>
            </div>
          </div>
        </Modal>
      )}

      {routeDetails && (
        <Modal title="Ver detalhes da rota" onClose={() => !routeLoading && setRouteDetails(null)}>
          <div className="space-y-4">
            <div>
              <p className="break-all text-sm font-semibold">Pedido #{routeDetails.order.id}</p>
              <p className="mt-1 text-sm text-neutral-500">
                Rota de tarefas {routeDetails.taskTypes.map((type) => type === "light" ? "leves" : "pesadas").join(" e ")}
              </p>
            </div>

            {routeLoading ? (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-neutral-500">
                <LoaderCircle className="size-4 animate-spin" /> Carregando rota...
              </p>
            ) : routeError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <p role="alert">{routeError}</p>
                <Button type="button" variant="outline" onClick={() => void openRouteDetails(routeDetails.order, routeDetails.taskTypes)} className="mt-3 rounded-xl bg-white">
                  Tentar novamente
                </Button>
              </div>
            ) : (
              <>
                {routeBestSeconds !== null && routeRandomSeconds !== null && (
                  <Card className="gap-3 rounded-2xl p-4 shadow-none">
                    <h3 className="font-semibold">Comparação dos tempos da rota</h3>
                    <p className="text-xs text-neutral-500">Estimativa da rota completa, somando os grupos leves e pesados.</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-xs text-emerald-800">Concluído em</p>
                        <p className="mt-1 font-semibold text-emerald-900">{formatRouteTime(routeBestSeconds)}</p>
                      </div>
                      <div className="rounded-xl bg-[#f3efe9] p-3">
                        <p className="text-xs text-neutral-600">Previsto sem sequência</p>
                        <p className="mt-1 font-semibold text-neutral-900">{formatRouteTime(routeRandomSeconds)}</p>
                      </div>
                    </div>
                    {routeTimeDifference !== null && (
                      <p className="text-sm text-neutral-600">
                        {routeTimeDifference > 0
                          ? `A melhor rota economiza ${formatRouteTime(routeTimeDifference)} em relação à rota aleatória.`
                          : routeTimeDifference < 0
                            ? `A melhor rota leva ${formatRouteTime(Math.abs(routeTimeDifference))} a mais que a rota aleatória.`
                            : "As duas estimativas de tempo são iguais."}
                      </p>
                    )}
                  </Card>
                )}

                                {routeGroups.map((group) => (
                  <Card key={group.taskType} className="gap-0 rounded-2xl p-4 shadow-none">
                    <h3 className="font-semibold">{group.title} na ordem da rota</h3>
                    {group.stops.length === 0 ? (
                      <p className="mt-3 text-sm text-neutral-500">Nenhuma tarefa neste grupo.</p>
                    ) : (
                      <ol className="mt-2 divide-y">
                        {group.stops.map((stop, index) => {
                          const finisherId = finishersByTaskId[stop.id.toLowerCase()];
                          const finisherName = finisherId ? usersById[finisherId] : null;
                          return (
                            <li key={stop.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                              <div className="flex min-w-0 gap-3">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-orange-soft text-xs font-semibold text-orange">{index + 1}</span>
                                <div className="min-w-0">
                                  <p className="break-words font-medium">{stop.name}</p>
                                  <p className="mt-0.5 text-xs text-neutral-500">{"Endere\u00e7o: "}{stop.address}</p>
                                  {stop.detail && <p className="mt-0.5 text-xs text-neutral-500">{stop.detail}</p>}
                                  {stop.completed && <p className="mt-1 text-xs text-emerald-700">{"Conclu\u00edda"}</p>}
                                  {stop.completed && <p className="mt-0.5 text-xs text-neutral-500">{"Respons\u00e1vel: "}{finisherName ?? "Funcion\u00e1rio n\u00e3o identificado"}</p>}
                                </div>
                              </div>
                              <span className="shrink-0 font-semibold">{stop.quantity} un.</span>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </Card>
                ))}

                <Image
                  src="/metric-validated.svg"
                  alt="Métrica validada: um metro equivale a 0,07 minuto, aproximadamente 4,2 segundos"
                  width={1536}
                  height={900}
                  className="mx-auto h-auto w-[45%] max-w-xs rounded-2xl"
                />
              </>
            )}
            <div className="flex justify-end border-t border-[#e8e2d9] pt-4">
              <Button type="button" onClick={() => setRouteDetails(null)} disabled={routeLoading} className="h-11 rounded-xl bg-orange px-5 text-white hover:bg-orange/90">Fechar</Button>
            </div>
          </div>
        </Modal>
      )}

      {deleteOrder && (
        <Modal title="Excluir pedido?" onClose={() => !saving && setDeleteOrder(null)}>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="break-all">Confirma a exclusão do pedido <strong>#{deleteOrder.id}</strong>?</p>
            <p className="mt-1">Esta ação não pode ser desfeita.</p>
          </div>
          {actionError && <p role="alert" className="mt-3 text-sm text-red-700">{actionError}</p>}
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setDeleteOrder(null)} disabled={saving} className="h-11 rounded-xl bg-white">Cancelar</Button>
            <Button type="button" variant="destructive" onClick={() => void handleDelete()} disabled={saving} className="h-11 rounded-xl px-5">
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {saving ? "Excluindo..." : "Excluir pedido"}
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
