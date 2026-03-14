"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ArrowLeftRight, Upload, TrendingUp, Users, DollarSign } from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";

type Transaction = {
  id: string;
  date: string;
  type: "sale" | "expense";
  amount: number;
  notes: string | null;
  customers: { name: string } | null;
  services: string[] | null;
};

export default function DashboardPage() {
  const { currentBranch } = useBranch();
  const supabase = createClient();

  const [todaySales, setTodaySales] = useState(0);
  const [mtdSales, setMtdSales] = useState(0);
  const [mtdExpenses, setMtdExpenses] = useState(0);
  const [openPayroll, setOpenPayroll] = useState(0);
  const [customerCount, setCustomerCount] = useState(0);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch]);

  async function load() {
    setLoading(true);
    const today = format(new Date(), "yyyy-MM-dd");
    const monthStart = format(startOfMonth(new Date()), "yyyy-MM-dd");
    const monthEnd = format(endOfMonth(new Date()), "yyyy-MM-dd");

    const [
      { data: todayTx },
      { data: mtdTx },
      { data: payrollData },
      { data: custCount },
      { data: recent },
    ] = await Promise.all([
      supabase.from("transactions").select("type, amount").eq("branch_id", currentBranch!.id).eq("date", today),
      supabase.from("transactions").select("type, amount").eq("branch_id", currentBranch!.id).gte("date", monthStart).lte("date", monthEnd),
      supabase.from("payroll_records").select("balance_remaining").eq("branch_id", currentBranch!.id),
      supabase.from("customers").select("id", { count: "exact", head: true }).eq("branch_id", currentBranch!.id),
      supabase.from("transactions").select("id, date, type, amount, notes, customers(name), services").eq("branch_id", currentBranch!.id).order("created_at", { ascending: false }).limit(10),
    ]);

    setTodaySales((todayTx ?? []).filter((t) => t.type === "sale").reduce((s, t) => s + t.amount, 0));
    setMtdSales((mtdTx ?? []).filter((t) => t.type === "sale").reduce((s, t) => s + t.amount, 0));
    setMtdExpenses((mtdTx ?? []).filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0));
    setOpenPayroll((payrollData ?? []).reduce((s, p) => s + Math.max(0, p.balance_remaining), 0));
    setCustomerCount((custCount as unknown as { count: number })?.count ?? 0);
    setRecentTx((recent as unknown as Transaction[]) ?? []);
    setLoading(false);
  }

  function fmt(n: number) { return "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 0 }); }

  const grossProfit = mtdSales - mtdExpenses;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {currentBranch?.name} · {format(new Date(), "EEEE, MMMM d, yyyy")}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/transactions/upload" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <Upload className="h-4 w-4 mr-1" /> Upload Image
          </Link>
          <Link href="/transactions/new" className={cn(buttonVariants({ size: "sm" }))}>
            <ArrowLeftRight className="h-4 w-4 mr-1" /> Add Entry
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Today&apos;s Sales</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className="text-2xl font-bold text-green-600">{fmt(todaySales)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{format(new Date(), "MMMM d")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">MTD Revenue</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className="text-2xl font-bold text-blue-600">{fmt(mtdSales)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{format(new Date(), "MMMM yyyy")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">MTD Gross Profit</CardTitle>
            <DollarSign className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className={`text-2xl font-bold ${grossProfit >= 0 ? "text-purple-600" : "text-red-600"}`}>{fmt(grossProfit)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mtdSales > 0 ? ((grossProfit / mtdSales) * 100).toFixed(1) + "% margin" : "No sales yet"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Total Customers</CardTitle>
            <Users className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className="text-2xl font-bold text-orange-600">{customerCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">in CRM</p>
          </CardContent>
        </Card>
      </div>

      {/* Open Payroll Balance */}
      {openPayroll > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-orange-800">Outstanding Payroll Balance</p>
            <p className="text-xs text-orange-600">Amount still owed to staff this period</p>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-xl font-bold text-orange-700">{fmt(openPayroll)}</p>
            <Link href="/payroll" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>View Payroll</Link>
          </div>
        </div>
      )}

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">Recent Transactions</CardTitle>
          <Link href="/transactions" className="text-xs text-primary hover:underline">View all →</Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Customer / Notes</TableHead>
                <TableHead>Services</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
              ) : recentTx.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                  No transactions yet. <Link href="/transactions/new" className="text-primary underline">Add one</Link> or <Link href="/transactions/upload" className="text-primary underline">upload a notebook photo</Link>.
                </TableCell></TableRow>
              ) : (
                recentTx.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm tabular-nums">{format(new Date(t.date + "T00:00:00"), "MMM d")}</TableCell>
                    <TableCell>
                      <Badge variant={t.type === "sale" ? "default" : "destructive"} className="text-xs">{t.type}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{t.customers?.name ?? t.notes ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t.services?.join(", ") ?? "—"}</TableCell>
                    <TableCell className={`text-right font-medium tabular-nums ${t.type === "sale" ? "text-green-700" : "text-red-700"}`}>
                      {fmt(t.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
