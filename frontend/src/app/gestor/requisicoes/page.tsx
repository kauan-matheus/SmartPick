import { AppHeader } from "@/components/app-header";
import { AuthGuard } from "@/components/auth-guard";
import { BottomNav } from "@/components/bottom-nav";
import { ManagerRequestsScreen } from "@/components/manager-requests-screen";
import { Sidebar } from "@/components/sidebar";

export default function ManagerRequestsPage() {
  return (
    <AuthGuard managerOnly>
      <div className="min-h-screen bg-[#faf8f5] md:flex">
        <Sidebar variant="manager" />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <AppHeader />
          <ManagerRequestsScreen />
        </div>
        <BottomNav variant="manager" />
      </div>
    </AuthGuard>
  );
}
