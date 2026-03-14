"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const CURRENT_YEAR = new Date().getFullYear();

type BranchSummary = {
  branch: { id: string; name: string };
  sales: number;
  expenses: number;
  paidExpenses: number;
  unpaidPlanned: number;
};

export default function ConsolidatedPage() {
  const { branches, isOwner } = useBranch();
  const supabase = createClient();
  const [year, setYear] = useState(CURRENT_YEAR);
  const [data, setData] = useState<BranchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOwner || !branches.length) return;
    load();
  }, [branches, year, isOwner]);

  async function load() {
    setLoading(true);
    const results: BranchSummary[] = [];

    for (const branch of branches) {
      const [{ data: txs }, { data: pe }] = await Promise.all([
        supabase.from("transactions").select("type, amount")
          .eq("branch_id", branch.id)
          .gte("date", `${year}-01-01`)
          .lte("date", `${year}-12-31`),
        supabase.from("planned_expenses").select("amount, is_paid, frequency")
          .eq("branch_id", branch.id),
      ]);

      const sales = (txs ?? []).filter((t) => t.type === "sale").reduce((s, t) => s + t.amount, 0);
      const expenses = (txs ?? []).filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

      // Monthly recurring unpaid + one-time unpaid
      const monthsInYear = 12;
      const unpaidPlanned = (pe ?? []).reduce((s, p) => {
        if (p.is_paid) return s;
        if (p.frequency === "monthly") return s + p.amount * monthsInYear;
        return s + p.amount;
      }, 0);

      results.push({ branch, sales, expenses, paidExpenses: expenses, unpaidPlanned });
    }

    setData(results);
    setLoading(false);
  }

  if (!isOwner) {
    return (
      <div className="max-w-xl">
        <Alert>
          <AlertDescription>This view is only available to the account owner.</AlertDescription>
        </Alert>
      </div>
    );
  }

  function fmt(n: number) { return "₱" + Math.round(n).toLocaleString("en-PH"); }

  const totals = data.reduce(
    (acc, d) => ({
      sales: acc.sales + d.sales,
      expenses: acc.expenses + d.expenses,
      unpaid: acc.unpaid + d.unpaidPlanned,
    }),
    { sales: 0, expenses: 0, unpaid: 0 }
  );
  const totalNet = totals.sales - totals.expenses - totals.unpaid;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">All Branches — Consolidated</h1>
          <p className="text-sm text-muted-foreground">Owner view across {branches.length} branches</p>
        </div>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-24 bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[CURRENT_YEAR - 1, CURRENT_YEAR].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Top-line summary */}
      <div className="grid grid-cols-4 gap-3">
        <div className="bg-white rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Total Sales</p>
          <p className="text-2xl font-bold text-green-600">{fmt(totals.sales)}</p>
          <p className="text-xs text-muted-foreground mt-1">All branches, {year}</p>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Total Expenses Paid</p>
          <p className="text-2xl font-bold text-red-600">{fmt(totals.expenses)}</p>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Projected Unpaid Expenses</p>
          <p className="text-2xl font-bold text-orange-500">{fmt(totals.unpaid)}</p>
          <p className="text-xs text-muted-foreground mt-1">Planned but not yet paid</p>
        </div>
        <div className={`rounded-lg border p-4 ${totalNet >= 0 ? "bg-blue-50" : "bg-red-50"}`}>
          <p className="text-xs text-muted-foreground">Net Profit (incl. projected)</p>
          <p className={`text-2xl font-bold ${totalNet >= 0 ? "text-blue-700" : "text-red-700"}`}>
            {fmt(totalNet)}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Sales − paid − unpaid planned</p>
        </div>
      </div>

      {/* Per-branch breakdown */}
      <div className="bg-white rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-gray-50">
              <th className="text-left px-4 py-3 font-medium">Branch</th>
              <th className="text-right px-3 py-3 font-medium">Sales</th>
              <th className="text-right px-3 py-3 font-medium">Expenses Paid</th>
              <th className="text-right px-3 py-3 font-medium">Unpaid Planned</th>
              <th className="text-right px-4 py-3 font-medium">Net Profit</th>
              <th className="text-right px-3 py-3 font-medium">Margin</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">Loading…</td></tr>
            ) : (
              data.map((d) => {
                const net = d.sales - d.expenses - d.unpaidPlanned;
                const margin = d.sales ? net / d.sales * 100 : 0;
                return (
                  <tr key={d.branch.id} className="border-b hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">{d.branch.name}</td>
                    <td className="text-right px-3 py-3 tabular-nums text-green-700 font-medium">{fmt(d.sales)}</td>
                    <td className="text-right px-3 py-3 tabular-nums text-red-700">{fmt(d.expenses)}</td>
                    <td className="text-right px-3 py-3 tabular-nums text-orange-600">{fmt(d.unpaidPlanned)}</td>
                    <td className={`text-right px-4 py-3 tabular-nums font-bold ${net >= 0 ? "text-blue-700" : "text-red-700"}`}>{fmt(net)}</td>
                    <td className={`text-right px-3 py-3 ${margin >= 0 ? "text-gray-700" : "text-red-700"}`}>{margin.toFixed(1)}%</td>
                  </tr>
                );
              })
            )}
            {/* Totals row */}
            {!loading && data.length > 1 && (
              <tr className="bg-gray-50 font-bold border-t-2">
                <td className="px-4 py-3">TOTAL</td>
                <td className="text-right px-3 py-3 tabular-nums text-green-700">{fmt(totals.sales)}</td>
                <td className="text-right px-3 py-3 tabular-nums text-red-700">{fmt(totals.expenses)}</td>
                <td className="text-right px-3 py-3 tabular-nums text-orange-600">{fmt(totals.unpaid)}</td>
                <td className={`text-right px-4 py-3 tabular-nums ${totalNet >= 0 ? "text-blue-700" : "text-red-700"}`}>{fmt(totalNet)}</td>
                <td className={`text-right px-3 py-3 ${(totals.sales ? totalNet / totals.sales * 100 : 0) >= 0 ? "" : "text-red-700"}`}>
                  {totals.sales ? (totalNet / totals.sales * 100).toFixed(1) + "%" : "—"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
