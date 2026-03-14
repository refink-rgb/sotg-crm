"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Users,
  FileText,
  TrendingUp,
  DollarSign,
  Banknote,
  Globe,
  LogOut,
  ChevronDown,
  UserCog,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LIME = "#A4C639";
const DARK = "#0f0f0f";
const DIVIDER = "#2a2a2a";
const NAV_HOVER = "#1e1e1e";
const NAV_INACTIVE = "#9ca3af";
const MUTED = "#6b7280";

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/income-statement", label: "P&L", icon: FileText },
  { href: "/cash-flow", label: "Cash Flow", icon: Banknote },
  { href: "/payroll", label: "Payroll", icon: DollarSign },
  { href: "/employees", label: "Employees", icon: UserCog },
  { href: "/forecast", label: "Forecast", icon: TrendingUp },
];

function NavLink({ href, label, icon: Icon, pathname }: { href: string; label: string; icon: React.ElementType; pathname: string }) {
  const isActive = pathname === href;
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors group"
      style={isActive ? { backgroundColor: LIME, color: "#000" } : { color: NAV_INACTIVE }}
      onMouseEnter={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.backgroundColor = NAV_HOVER; }}
      onMouseLeave={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {label}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { branches, currentBranch, setCurrentBranch, isOwner } = useBranch();
  const supabase = createClient();

  async function logout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="fixed inset-y-0 left-0 w-56 flex flex-col z-10" style={{ backgroundColor: DARK }}>

      {/* Brand */}
      <div className="px-4 py-5" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-6 rounded-sm flex-shrink-0" style={{ backgroundColor: LIME }} />
          <div>
            <p className="font-bold text-sm text-white leading-tight">Salon On The Go</p>
            <p className="text-xs mt-0.5" style={{ color: MUTED }}>Business Manager</p>
          </div>
        </div>
      </div>

      {/* Branch selector */}
      <div className="px-3 py-3" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="w-full inline-flex items-center justify-between rounded-md px-2.5 text-xs h-7 text-white transition-colors"
            style={{ backgroundColor: "#1e1e1e", border: `1px solid ${DIVIDER}` }}
          >
            <span className="truncate">{currentBranch?.name ?? "Select branch"}</span>
            <ChevronDown className="h-3 w-3 ml-1 shrink-0 opacity-50" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            {branches.map((b) => (
              <DropdownMenuItem key={b.id} onClick={() => setCurrentBranch(b)}>
                {b.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {nav.map((item) => (
          <NavLink key={item.href} {...item} pathname={pathname} />
        ))}
        {isOwner && (
          <NavLink href="/consolidated" label="All Branches" icon={Globe} pathname={pathname} />
        )}
      </nav>

      {/* Sign out */}
      <div className="px-3 py-3" style={{ borderTop: `1px solid ${DIVIDER}` }}>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs transition-colors"
          style={{ color: MUTED }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor = NAV_HOVER;
            (e.currentTarget as HTMLElement).style.color = "#fff";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor = "transparent";
            (e.currentTarget as HTMLElement).style.color = MUTED;
          }}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
