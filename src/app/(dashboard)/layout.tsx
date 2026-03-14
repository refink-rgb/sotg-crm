export const dynamic = "force-dynamic";

import { BranchProvider } from "@/lib/branch-context";
import { Sidebar } from "@/components/nav/sidebar";
import { Toaster } from "@/components/ui/sonner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <BranchProvider>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />
        <main className="ml-56 flex-1 p-6 overflow-auto">
          {children}
        </main>
      </div>
      <Toaster />
    </BranchProvider>
  );
}
