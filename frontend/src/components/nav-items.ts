import {
  ClipboardList,
  FileText,
  LayoutDashboard,
  User,
} from "lucide-react";

export const navItems = [
  { label: "Pedidos", icon: ClipboardList, href: "/tarefas-designadas" },
  { label: "Meus Dados", icon: User, href: "/meus-dados" },
];

export const managerNavItems = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/gestor/dashboard" },
  { label: "Pedidos", icon: ClipboardList, href: "/gestor/pedidos" },
  { label: "Requisições", icon: FileText, href: "/gestor/requisicoes" },
  { label: "Meus dados", icon: User, href: "/meus-dados" },
];
