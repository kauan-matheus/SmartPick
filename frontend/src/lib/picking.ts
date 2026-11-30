import { api } from "@/lib/api";
import type { Order, OrderTaskSummary } from "@/lib/orders";

export type TaskType = "light" | "heavy";

export interface PickingStop {
  id: string;
  address: string;
  location: string;
  name: string;
  detail: string;
  quantity: number;
  requiresForklift: boolean;
  completed: boolean;
}

interface ApiTaskInPath {
  id: string;
  description: string;
  quantity: number;
  position: string | { x: number; y: number };
  productId: string;
}

interface ApiPickingPlan {
  lightTasks: ApiTaskInPath[];
  heavyTasks: ApiTaskInPath[];
  bestTime: string;
  randomTime: string;
}

export interface PickingPlan {
  light: PickingStop[];
  heavy: PickingStop[];
  bestTime: string;
  randomTime: string;
}

function toStops(
  tasks: ApiTaskInPath[],
  orderItems: OrderTaskSummary[],
  requiresForklift: boolean,
): PickingStop[] {
  const itemsByTaskId = new Map(orderItems.map((item) => [item.id.toLowerCase(), item]));

  return tasks.map((task) => {
      const item = itemsByTaskId.get(task.id.toLowerCase());
      const position =
        typeof task.position === "string"
          ? {
              address: task.position.trim() || "Endereço não informado",
              location: "",
            }
          : {
              address: `(${task.position.x}, ${task.position.y})`,
              location: `Coordenadas do endereço · X ${task.position.x} · Y ${task.position.y}`,
            };
  
      return {
        id: task.id,
        ...position,
        name: item?.name || task.description || "Produto",
        detail: item?.detail ?? "",
        quantity: task.quantity,
        requiresForklift,
        completed: item?.completed ?? false,
      };
    });
}

export async function getPickingPlan(order: Order): Promise<PickingPlan> {
  const { data } = await api.post<ApiPickingPlan>(
    `/api/PathFind/${encodeURIComponent(order.id)}`,
  );

  return {
    light: toStops(data.lightTasks ?? [], order.lightItems, false),
    heavy: toStops(data.heavyTasks ?? [], order.heavyItems, true),
    bestTime: data.bestTime ?? "0",
    randomTime: data.randomTime ?? "0",
  };
}
