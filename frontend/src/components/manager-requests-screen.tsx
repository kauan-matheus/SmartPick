"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Clock3, Eye, LoaderCircle, RotateCw, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/lib/auth";

interface RequestOrder {
  id: string;
  description: string;
  destinatario: string;
  transportadora: string;
  totalProdutos: number;
  dataColeta: string;
  status: number | string;
}

interface ApiRequest {
  id: string;
  justification: string;
  status: number | string;
  objective: number | string;
  order: RequestOrder;
  creationDate?: string;
  createdAt?: string;
}

type Decision = { id: string; action: "confirm" | "reject" } | null;

function requestStatus(value: number | string) {
  const normalized = String(value).trim().toUpperCase();
  if (normalized === "1" || normalized === "CONFIRMADO") {
    return { label: "Confirmada", className: "bg-green-100 text-green-700", pending: false };
  }
  if (normalized === "2" || normalized === "NEGADO") {
    return { label: "Rejeitada", className: "bg-red-100 text-red-700", pending: false };
  }
  return { label: "Pendente", className: "bg-amber-100 text-amber-800", pending: true };
}

function requestObjective(value: number | string) {
  const normalized = String(value).trim().toUpperCase();
  return normalized === "0" || normalized === "CANCELORDER"
    ? "Cancelamento de pedido"
    : "Outra solicitação";
}

function recentTimestamp(request: ApiRequest) {
  const timestamp = Date.parse(request.creationDate ?? request.createdAt ?? "");
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(date);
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
          <h2 className="break-all text-lg font-semibold">{title}</h2>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar" className="size-9 shrink-0 rounded-full">
            <X className="size-4" />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function ManagerRequestsScreen() {
  const [requests, setRequests] = useState<ApiRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<ApiRequest | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [decision, setDecision] = useState<Decision>(null);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await api.get<ApiRequest[]>("/api/request");
      setRequests(response.data);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Não foi possível carregar as requisições."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const sortedRequests = useMemo(() => [...requests].sort((a, b) => {
    const aDate = recentTimestamp(a);
    const bDate = recentTimestamp(b);
    if (aDate !== null && bDate !== null && aDate !== bDate) return bDate - aDate;
    if (aDate !== null && bDate === null) return -1;
    if (aDate === null && bDate !== null) return 1;
    return b.id.localeCompare(a.id);
  }), [requests]);

  async function openDetails(request: ApiRequest) {
    setSelectedRequest(request);
    setDetailsError("");
    setDetailsLoading(true);
    try {
      const response = await api.get<ApiRequest>(`/api/request/${encodeURIComponent(request.id)}`);
      setSelectedRequest(response.data);
    } catch (error) {
      setDetailsError(getErrorMessage(error, "Não foi possível carregar os detalhes da requisição."));
    } finally {
      setDetailsLoading(false);
    }
  }

  async function submitDecision() {
    if (!decision || busy) return;
    setBusy(true);
    setActionError("");
    try {
      const endpoint = decision.action === "confirm" ? "confirm" : "reject";
      await api.post(`/api/request/${endpoint}/${encodeURIComponent(decision.id)}`);
      setNotice(decision.action === "confirm" ? "Requisição confirmada." : "Requisição rejeitada.");
      setDecision(null);
      if (selectedRequest?.id === decision.id) setSelectedRequest(null);
      await loadRequests();
    } catch (error) {
      setActionError(getErrorMessage(error, "Não foi possível atualizar a requisição."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-orange">Área do gestor</p>
          <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Requisições</h1>
          <p className="mt-1 text-sm text-neutral-500">Analise e responda às solicitações dos pedidos.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void loadRequests()} disabled={loading} className="h-10 rounded-xl bg-white">
          <RotateCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      {notice && (
        <div role="status" className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Fechar aviso"><X className="size-4" /></button>
        </div>
      )}

      <div className="mt-5 flex items-center justify-between text-sm text-neutral-500">
        <span>{sortedRequests.length} {sortedRequests.length === 1 ? "requisição" : "requisições"}</span>
        <span className="flex items-center gap-1"><Clock3 className="size-4" /> Mais recentes primeiro</span>
      </div>

      {loading ? (
        <p className="mt-10 flex items-center justify-center gap-2 text-sm text-neutral-500"><LoaderCircle className="size-4 animate-spin" /> Carregando requisições...</p>
      ) : loadError ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p role="alert">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void loadRequests()} className="mt-3 rounded-xl bg-white">Tentar novamente</Button>
        </div>
      ) : sortedRequests.length === 0 ? (
        <p className="mt-10 text-center text-sm text-neutral-500">Nenhuma requisição encontrada.</p>
      ) : (
        <div className="mt-3 grid gap-3">
          {sortedRequests.map((request) => {
            const status = requestStatus(request.status);
            return (
              <Card key={request.id} className="gap-0 rounded-2xl p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all text-xs text-neutral-500">Requisição #{request.id}</span>
                      <Badge variant="secondary" className={status.className}>{status.label}</Badge>
                    </div>
                    <h2 className="mt-2 text-lg font-semibold">{request.order?.description || "Pedido"}</h2>
                    <p className="mt-1 text-sm text-neutral-600">{requestObjective(request.objective)} · Pedido #{request.order?.id}</p>
                    <p className="mt-2 line-clamp-2 text-sm text-neutral-600">{request.justification}</p>
                    {(request.creationDate || request.createdAt) && formatDate(request.creationDate ?? request.createdAt) && (
                      <p className="mt-2 text-xs text-neutral-500">{formatDate(request.creationDate ?? request.createdAt)}</p>
                    )}
                  </div>
                  <div className="flex gap-2 sm:shrink-0">
                    <Button type="button" variant="outline" onClick={() => void openDetails(request)} className="rounded-xl bg-white">
                      <Eye className="size-4" /> Detalhes
                    </Button>
                    {status.pending && (
                      <>
                        <Button type="button" onClick={() => { setActionError(""); setDecision({ id: request.id, action: "confirm" }); }} className="rounded-xl bg-orange text-white hover:bg-orange/90">
                          <Check className="size-4" />
                          <span className="sr-only sm:not-sr-only">Confirmar</span>
                        </Button>
                        <Button type="button" variant="outline" onClick={() => { setActionError(""); setDecision({ id: request.id, action: "reject" }); }} className="rounded-xl bg-white text-red-700 hover:bg-red-50">
                          <X className="size-4" />
                          <span className="sr-only sm:not-sr-only">Rejeitar</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {selectedRequest && (
        <Modal title={`Requisição #${selectedRequest.id}`} onClose={() => !detailsLoading && setSelectedRequest(null)}>
          {detailsLoading ? (
            <p className="flex items-center gap-2 text-sm text-neutral-500"><LoaderCircle className="size-4 animate-spin" /> Carregando detalhes...</p>
          ) : (
            <div className="space-y-4">
              {detailsError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{detailsError}</p>}
              <div className="grid gap-3 rounded-2xl border border-[#e8e2d9] bg-white p-4 text-sm sm:grid-cols-2">
                <div><p className="text-xs text-neutral-500">Status</p><p className="mt-1 font-medium">{requestStatus(selectedRequest.status).label}</p></div>
                <div><p className="text-xs text-neutral-500">Objetivo</p><p className="mt-1 font-medium">{requestObjective(selectedRequest.objective)}</p></div>
                <div><p className="text-xs text-neutral-500">Pedido</p><p className="mt-1 break-all font-medium">#{selectedRequest.order?.id}</p></div>
                <div><p className="text-xs text-neutral-500">Categoria</p><p className="mt-1 font-medium">{selectedRequest.order?.description}</p></div>
                <div><p className="text-xs text-neutral-500">Destinatário</p><p className="mt-1 font-medium">{selectedRequest.order?.destinatario}</p></div>
                <div><p className="text-xs text-neutral-500">Transportadora</p><p className="mt-1 font-medium">{selectedRequest.order?.transportadora}</p></div>
                <div><p className="text-xs text-neutral-500">Unidades</p><p className="mt-1 font-medium">{selectedRequest.order?.totalProdutos}</p></div>
                <div><p className="text-xs text-neutral-500">Coleta</p><p className="mt-1 font-medium">{formatDate(selectedRequest.order?.dataColeta)}</p></div>
              </div>
              <div className="rounded-2xl border border-[#e8e2d9] bg-white p-4">
                <h3 className="text-sm font-semibold">Justificativa</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{selectedRequest.justification}</p>
              </div>
              {requestStatus(selectedRequest.status).pending && (
                <div className="flex flex-col-reverse gap-2 border-t border-[#e8e2d9] pt-4 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => { setActionError(""); setDecision({ id: selectedRequest.id, action: "reject" }); }} className="rounded-xl bg-white text-red-700">Rejeitar</Button>
                  <Button type="button" onClick={() => { setActionError(""); setDecision({ id: selectedRequest.id, action: "confirm" }); }} className="rounded-xl bg-orange text-white hover:bg-orange/90">Confirmar cancelamento</Button>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}

      {decision && (
        <Modal title={decision.action === "confirm" ? "Confirmar cancelamento?" : "Rejeitar requisição?"} onClose={() => !busy && setDecision(null)}>
          <p className="text-sm text-neutral-600">
            {decision.action === "confirm"
              ? "Ao confirmar, o pedido e suas tarefas serão cancelados."
              : "A requisição será marcada como rejeitada e o pedido continuará disponível."}
          </p>
          {actionError && <p role="alert" className="mt-3 text-sm text-red-700">{actionError}</p>}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setDecision(null)} disabled={busy} className="rounded-xl bg-white">Voltar</Button>
            <Button type="button" onClick={() => void submitDecision()} disabled={busy} className={`rounded-xl text-white ${decision.action === "confirm" ? "bg-orange hover:bg-orange/90" : "bg-red-600 hover:bg-red-700"}`}>
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              {busy ? "Processando..." : decision.action === "confirm" ? "Confirmar cancelamento" : "Rejeitar requisição"}
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
