"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { format, getDaysInMonth, startOfMonth } from "date-fns";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const CURRENT_YEAR = new Date().getFullYear();

export default function CashFlowPage() {
  const { currentBranch } = useBranch();
  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(new Date().getMonth()); // 0-indexed
  const [rows, setRows] = useState<{ date: string; cashIn: number; cashOut: number; balance: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch, year, month]);

  async function load() {
    setLoading(true);
    const daysInMonth = getDaysInMonth(new Date(year, month, 1));
    const start = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const end = `${year}-${String(month + 1).padStart(2, "0")}-${daysInMonth}`;

    const { data } = await supabase
      .from("transactions")
      .select("date, type, amount")
      .eq("branch_id", currentBranch!.id)
      .gte("date", start)
      .lte("date", end);

    // Aggregate by day
    const byDay: Record<string, { cashIn: number; cashOut: number }> = {};
    for (const tx of data ?? []) {
      if (!byDay[tx.date]) byDay[tx.date] = { cashIn: 0, cashOut: 0 };
      if (tx.type === "sale") byDay[tx.date].cashIn += tx.amount;
      else byDay[tx.date].cashOut += tx.amount;
    }

    // Build daily rows with running balance
    let balance = 0;
    const daily = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const cashIn = byDay[dateStr]?.cashIn ?? 0;
      const cashOut = byDay[dateStr]?.cashOut ?? 0;
      balance += cashIn - cashOut;
      if (cashIn > 0 || cashOut > 0) {
        daily.push({ date: dateStr, cashIn, cashOut, balance });
      }
    }

    setRows(daily);
    setLoading(false);
  }

  function fmt(n: number) {
    if (n === 0) return "—";
    return "₱" + Math.round(n).toLocaleString("en-PH");
  }

  const totalIn = rows.reduce((s, r) => s + r.cashIn, 0);
  const totalOut = rows.reduce((s, r) => s + r.cashOut, 0);
  const endBalance = rows[rows.length - 1]?.balance ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Cash Flow</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <div className="flex gap-2">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-36 bg-white"><SelectValue /></SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-24 bg-white"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total Cash In</p>
          <p className="text-xl font-bold text-green-600">{fmt(totalIn)}</p>
        </div>
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total Cash Out</p>
          <p className="text-xl font-bold text-red-600">{fmt(totalOut)}</p>
        </div>
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Month-End Balance</p>
          <p className={`text-xl font-bold ${endBalance >= 0 ? "text-blue-600" : "text-red-600"}`}>{fmt(endBalance)}</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Day</TableHead>
              <TableHead className="text-right">Cash In</TableHead>
              <TableHead className="text-right">Cash Out</TableHead>
              <TableHead className="text-right">Daily Net</TableHead>
              <TableHead className="text-right">Running Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No transactions this month.</TableCell></TableRow>
            ) : (
              rows.map((r) => {
                const net = r.cashIn - r.cashOut;
                return (
                  <TableRow key={r.date}>
                    <TableCell className="tabular-nums text-sm">{format(new Date(r.date + "T00:00:00"), "MMM d, yyyy")}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{format(new Date(r.date + "T00:00:00"), "EEEE")}</TableCell>
                    <TableCell className="text-right tabular-nums text-green-700 font-medium">{fmt(r.cashIn)}</TableCell>
                    <TableCell className="text-right tabular-nums text-red-700">{fmt(r.cashOut)}</TableCell>
                    <TableCell className={`text-right tabular-nums font-medium ${net >= 0 ? "text-green-700" : "text-red-700"}`}>
                      {net > 0 ? "+" : ""}{fmt(net)}
                    </TableCell>
                    <TableCell className={`text-right tabular-nums font-semibold ${r.balance >= 0 ? "text-gray-900" : "text-red-700"}`}>
                      {fmt(r.balance)}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
