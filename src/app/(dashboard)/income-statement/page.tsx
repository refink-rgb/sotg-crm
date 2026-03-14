"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type MonthData = {
  month: number;
  sales: number;
  expenses: number;
  expensesByCategory: Record<string, number>;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

export default function IncomeStatementPage() {
  const { currentBranch } = useBranch();
  const [year, setYear] = useState(CURRENT_YEAR);
  const [monthlyData, setMonthlyData] = useState<MonthData[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch, year]);

  async function load() {
    setLoading(true);
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;

    const { data } = await supabase
      .from("transactions")
      .select("date, type, amount, category")
      .eq("branch_id", currentBranch!.id)
      .gte("date", start)
      .lte("date", end);

    const monthly: Record<number, MonthData> = {};
    for (let m = 1; m <= 12; m++) {
      monthly[m] = { month: m, sales: 0, expenses: 0, expensesByCategory: {} };
    }

    const catSet = new Set<string>();

    for (const tx of data ?? []) {
      const m = new Date(tx.date).getMonth() + 1;
      if (tx.type === "sale") {
        monthly[m].sales += tx.amount;
      } else {
        monthly[m].expenses += tx.amount;
        const cat = tx.category ?? "Other";
        catSet.add(cat);
        monthly[m].expensesByCategory[cat] = (monthly[m].expensesByCategory[cat] ?? 0) + tx.amount;
      }
    }

    setMonthlyData(Object.values(monthly));
    setCategories(Array.from(catSet).sort());
    setLoading(false);
  }

  function fmt(n: number) {
    if (n === 0) return "—";
    return "₱" + Math.round(n).toLocaleString("en-PH");
  }

  function fmtPct(n: number, total: number) {
    if (!total) return "—";
    return (n / total * 100).toFixed(1) + "%";
  }

  const activeMonths = monthlyData.filter((m) => m.sales > 0 || m.expenses > 0);
  const totals = monthlyData.reduce(
    (acc, m) => ({
      sales: acc.sales + m.sales,
      expenses: acc.expenses + m.expenses,
    }),
    { sales: 0, expenses: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">P&L / Income Statement</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-28 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {YEARS.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <div className="bg-white rounded-lg border overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50">
                <th className="text-left px-4 py-3 font-medium w-40">Line Item</th>
                {monthlyData.map((m) => (
                  <th key={m.month} className="text-right px-3 py-3 font-medium min-w-[80px]">
                    {MONTHS[m.month - 1]}
                  </th>
                ))}
                <th className="text-right px-4 py-3 font-medium min-w-[90px]">Total</th>
                <th className="text-right px-3 py-3 font-medium w-16">%</th>
              </tr>
            </thead>
            <tbody>
              {/* Sales */}
              <tr className="border-b font-semibold bg-green-50">
                <td className="px-4 py-2 text-green-800">Sales</td>
                {monthlyData.map((m) => (
                  <td key={m.month} className="text-right px-3 py-2 tabular-nums text-green-700">
                    {fmt(m.sales)}
                  </td>
                ))}
                <td className="text-right px-4 py-2 tabular-nums font-bold text-green-700">{fmt(totals.sales)}</td>
                <td className="text-right px-3 py-2 text-green-700">100%</td>
              </tr>

              {/* Expenses header */}
              <tr className="border-b bg-gray-50">
                <td className="px-4 py-2 font-semibold text-red-700">Expenses</td>
                {monthlyData.map((m) => (
                  <td key={m.month} className="text-right px-3 py-2 tabular-nums text-red-700 font-semibold">
                    {fmt(m.expenses)}
                  </td>
                ))}
                <td className="text-right px-4 py-2 tabular-nums font-bold text-red-700">{fmt(totals.expenses)}</td>
                <td className="text-right px-3 py-2 text-red-700">
                  {fmtPct(totals.expenses, totals.sales)}
                </td>
              </tr>

              {/* Expense breakdown by category */}
              {categories.map((cat) => {
                const catTotal = monthlyData.reduce((s, m) => s + (m.expensesByCategory[cat] ?? 0), 0);
                if (!catTotal) return null;
                return (
                  <tr key={cat} className="border-b">
                    <td className="px-4 py-1.5 pl-8 text-muted-foreground text-xs">{cat}</td>
                    {monthlyData.map((m) => (
                      <td key={m.month} className="text-right px-3 py-1.5 tabular-nums text-xs text-muted-foreground">
                        {fmt(m.expensesByCategory[cat] ?? 0)}
                      </td>
                    ))}
                    <td className="text-right px-4 py-1.5 tabular-nums text-xs text-muted-foreground">{fmt(catTotal)}</td>
                    <td className="text-right px-3 py-1.5 text-xs text-muted-foreground">
                      {fmtPct(catTotal, totals.sales)}
                    </td>
                  </tr>
                );
              })}

              {/* Gross Profit */}
              <tr className="border-t-2 bg-blue-50 font-bold">
                <td className="px-4 py-3 text-blue-800">Gross Profit</td>
                {monthlyData.map((m) => {
                  const gp = m.sales - m.expenses;
                  return (
                    <td key={m.month} className={`text-right px-3 py-3 tabular-nums ${gp >= 0 ? "text-blue-700" : "text-red-700"}`}>
                      {fmt(gp)}
                    </td>
                  );
                })}
                <td className={`text-right px-4 py-3 tabular-nums ${totals.sales - totals.expenses >= 0 ? "text-blue-700" : "text-red-700"}`}>
                  {fmt(totals.sales - totals.expenses)}
                </td>
                <td className="text-right px-3 py-3 text-blue-700">
                  {fmtPct(totals.sales - totals.expenses, totals.sales)}
                </td>
              </tr>

              {/* Avg per Day (sales / working days approx) */}
              <tr className="border-t">
                <td className="px-4 py-2 text-muted-foreground text-xs">Avg/Day (÷26)</td>
                {monthlyData.map((m) => (
                  <td key={m.month} className="text-right px-3 py-2 tabular-nums text-xs text-muted-foreground">
                    {m.sales ? fmt(m.sales / 26) : "—"}
                  </td>
                ))}
                <td className="text-right px-4 py-2 tabular-nums text-xs text-muted-foreground">
                  {totals.sales ? fmt(totals.sales / (activeMonths.length * 26)) : "—"}
                </td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
