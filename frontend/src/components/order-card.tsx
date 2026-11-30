import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Order, OrderStatus } from "@/lib/orders";

const statusConfig: Record<
  OrderStatus,
  { label: string; badge: string }
> = {
  alerta: {
    label: "Alerta de prazo",
    badge: "bg-warn-bg text-warn-fg",
  },
  aguardando: {
    label: "Aguardando",
    badge: "bg-muted-bg text-neutral-600",
  },
  em_progresso: {
    label: "Em progresso",
    badge: "bg-orange-soft text-orange",
  },
  em_verificacao: {
    label: "Em verificação",
    badge: "bg-amber-100 text-amber-800",
  },
  cancelado: {
    label: "Cancelado",
    badge: "bg-red-100 text-red-700",
  },
  concluido: {
    label: "Concluído",
    badge: "bg-green-100 text-green-700",
  },
};

interface OrderCardProps {
  order: Order;
}

export function OrderCard({ order }: OrderCardProps) {
  const status = statusConfig[order.status];

  return (
    <Card className="h-full gap-0 rounded-2xl p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-500">
          Pedido #{order.id}
        </span>
        <Badge variant="secondary" className={status.badge}>
          {status.label}
        </Badge>
      </div>

      <h2 className="mt-2 text-lg font-semibold">{order.category}</h2>

      <dl className="mt-3 mb-4 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="shrink-0 text-neutral-500">Destinatário</dt>
          <dd className="text-right font-medium">{order.recipient}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="shrink-0 text-neutral-500">Transportadora</dt>
          <dd className="text-right font-medium">
            {order.carrier} · Coleta {order.pickup}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between border-t pt-3 text-sm">
        <span className="font-semibold">{order.units} unidades</span>
        <Link
          href={`/tarefas-designadas/${order.id}`}
          className="flex items-center gap-1 font-semibold text-orange hover:underline"
        >
          {order.status === "em_verificacao" ? "Ver análise" : "Ver pedido"}
          <ArrowRight className="size-4" />
        </Link>
      </div>
    </Card>
  );
}
