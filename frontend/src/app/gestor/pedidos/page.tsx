import { AppHeader } from "@/components/app-header";
import { AuthGuard } from "@/components/auth-guard";
import { BottomNav } from "@/components/bottom-nav";
import { ManagerOrdersScreen } from "@/components/manager-orders-screen";
import { Sidebar } from "@/components/sidebar";

export default async function ManagerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;

  return (
    <AuthGuard managerOnly>
      <div className="min-h-screen bg-[#faf8f5] md:flex">
        <Sidebar variant="manager" />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <AppHeader />
          <ManagerOrdersScreen initialStatusFilter={status} />
        </div>
        <BottomNav variant="manager" />
      </div>
    </AuthGuard>
  );
}
