import { AppHeader } from "@/components/app-header";
import { AuthGuard } from "@/components/auth-guard";
import { BottomNav } from "@/components/bottom-nav";
import { ManagerOrdersScreen } from "@/components/manager-orders-screen";
import { Sidebar } from "@/components/sidebar";

export default function ManagerOrdersPage() {
  return (
    <AuthGuard managerOnly>
      <div className="min-h-screen bg-[#faf8f5] md:flex">
        <Sidebar variant="manager" />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <AppHeader />
          <ManagerOrdersScreen />
        </div>
        <BottomNav variant="manager" />
      </div>
    </AuthGuard>
  );
}
