"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, Trash2, CheckCircle } from "lucide-react";
import { toast } from "sonner";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const CURRENT_YEAR = new Date().getFullYear();

type PlannedExpense = {
  id: string;
  name: string;
  amount: number;
  frequency: string;
  due_date: string | null;
  month: number | null;
  year: number | null;
  is_paid: boolean;
};

type Projection = {
  month: number;
  year: number;
  projected_amount: number;
};

export default function ForecastPage() {
  const { currentBranch } = useBranch();
  const supabase = createClient();
  const [selectedYear, setSelectedYear] = useState(CURRENT_YEAR);
  const [planned, setPlanned] = useState<PlannedExpense[]>([]);
  const [projections, setProjections] = useState<Projection[]>([]);
  const [actuals, setActuals] = useState<Record<string, { sales: number; expenses: number }>>({});
  const [loading, setLoading] = useState(true);

  // New expense form
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newFreq, setNewFreq] = useState("monthly");
  const [newDueDate, setNewDueDate] = useState("");
  const [newMonth, setNewMonth] = useState<string>("");

  // Ads ROI
  const [adSpend, setAdSpend] = useState("");
  const [messages, setMessages] = useState("");
  const [converted, setConverted] = useState("");
  const [avgSale, setAvgSale] = useState("");

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch, selectedYear]);

  async function load() {
    setLoading(true);
    const [{ data: pe }, { data: proj }, { data: tx }] = await Promise.all([
      supabase.from("planned_expenses").select("*").eq("branch_id", currentBranch!.id).order("due_date"),
      supabase.from("revenue_projections").select("*").eq("branch_id", currentBranch!.id).eq("year", selectedYear),
      supabase.from("transactions").select("date, type, amount").eq("branch_id", currentBranch!.id)
        .gte("date", `${selectedYear}-01-01`).lte("date", `${selectedYear}-12-31`),
    ]);
    setPlanned((pe as PlannedExpense[]) ?? []);

    // Build projections array with all 12 months
    const projMap: Record<number, number> = {};
    for (const p of proj ?? []) projMap[p.month] = p.projected_amount;
    setProjections(Array.from({ length: 12 }, (_, i) => ({
      month: i + 1, year: selectedYear, projected_amount: projMap[i + 1] ?? 0,
    })));

    // Actuals by month
    const act: Record<string, { sales: number; expenses: number }> = {};
    for (const t of tx ?? []) {
      const m = new Date(t.date).getMonth() + 1;
      const key = String(m);
      if (!act[key]) act[key] = { sales: 0, expenses: 0 };
      if (t.type === "sale") act[key].sales += t.amount;
      else act[key].expenses += t.amount;
    }
    setActuals(act);
    setLoading(false);
  }

  async function addPlannedExpense() {
    if (!newName || !newAmount || !currentBranch) { toast.error("Name and amount required"); return; }
    await supabase.from("planned_expenses").insert({
      branch_id: currentBranch.id,
      name: newName,
      amount: parseFloat(newAmount),
      frequency: newFreq,
      due_date: newDueDate || null,
      month: newMonth ? Number(newMonth) : null,
      year: newFreq === "one_time" ? selectedYear : null,
    });
    setNewName(""); setNewAmount(""); setNewDueDate(""); setNewMonth("");
    toast.success("Expense added");
    load();
  }

  async function deletePlanned(id: string) {
    await supabase.from("planned_expenses").delete().eq("id", id);
    load();
  }

  async function togglePaid(expense: PlannedExpense) {
    await supabase.from("planned_expenses").update({ is_paid: !expense.is_paid }).eq("id", expense.id);
    load();
  }

  async function updateProjection(m: number, value: string) {
    setProjections((prev) => prev.map((p) => p.month === m ? { ...p, projected_amount: parseFloat(value) || 0 } : p));
    await supabase.from("revenue_projections").upsert({
      branch_id: currentBranch!.id,
      month: m,
      year: selectedYear,
      projected_amount: parseFloat(value) || 0,
    }, { onConflict: "branch_id,month,year" });
  }

  function fmt(n: number) {
    if (!n) return "—";
    return "₱" + Math.round(n).toLocaleString("en-PH");
  }

  // Ads ROI calcs
  const adSpendNum = parseFloat(adSpend) || 0;
  const msgNum = parseFloat(messages) || 0;
  const convNum = parseFloat(converted) || 0;
  const avgSaleNum = parseFloat(avgSale) || 0;
  const costPerMsg = msgNum ? adSpendNum / msgNum : 0;
  const costPerCustomer = convNum ? adSpendNum / convNum : 0;
  const convRate = msgNum ? convNum / msgNum * 100 : 0;
  const projectedRevenue = avgSaleNum && costPerCustomer ? (adSpendNum / costPerCustomer) * avgSaleNum : 0;

  // Monthly planned expense amounts by month
  function plannedForMonth(m: number) {
    return planned.filter((pe) => {
      if (pe.frequency === "monthly") return true;
      if (pe.frequency === "one_time" && pe.month === m) return true;
      return false;
    }).reduce((s, pe) => s + (pe.is_paid ? 0 : pe.amount), 0);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Forecast</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
          <SelectTrigger className="w-24 bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="projections">
        <TabsList>
          <TabsTrigger value="projections">Revenue Projections</TabsTrigger>
          <TabsTrigger value="expenses">Planned Expenses</TabsTrigger>
          <TabsTrigger value="ads">Meta Ads ROI</TabsTrigger>
        </TabsList>

        {/* PROJECTIONS TAB */}
        <TabsContent value="projections" className="mt-4">
          <div className="bg-white rounded-lg border overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium">Month</th>
                  <th className="text-right px-3 py-3 font-medium">Actual Sales</th>
                  <th className="text-right px-3 py-3 font-medium">Actual Expenses</th>
                  <th className="text-right px-3 py-3 font-medium">Projected Sales</th>
                  <th className="text-right px-3 py-3 font-medium">Planned Unpaid Exp.</th>
                  <th className="text-right px-4 py-3 font-medium">Projected Net</th>
                </tr>
              </thead>
              <tbody>
                {projections.map((proj) => {
                  const act = actuals[String(proj.month)] ?? { sales: 0, expenses: 0 };
                  const unpaidPlanned = plannedForMonth(proj.month);
                  const netSales = act.sales || proj.projected_amount;
                  const totalExp = act.expenses + unpaidPlanned;
                  const net = netSales - totalExp;
                  const hasActual = act.sales > 0;

                  return (
                    <tr key={proj.month} className="border-b hover:bg-gray-50">
                      <td className="px-4 py-2 font-medium">{MONTHS[proj.month - 1]}</td>
                      <td className={`text-right px-3 py-2 tabular-nums font-medium ${hasActual ? "text-green-700" : "text-muted-foreground"}`}>
                        {hasActual ? fmt(act.sales) : "—"}
                      </td>
                      <td className={`text-right px-3 py-2 tabular-nums ${act.expenses ? "text-red-700" : "text-muted-foreground"}`}>
                        {act.expenses ? fmt(act.expenses) : "—"}
                      </td>
                      <td className="text-right px-3 py-2">
                        {hasActual ? (
                          <span className="text-xs text-muted-foreground">Actual used</span>
                        ) : (
                          <input
                            type="number"
                            defaultValue={proj.projected_amount || ""}
                            onBlur={(e) => updateProjection(proj.month, e.target.value)}
                            className="w-28 text-right text-sm border rounded px-2 py-1 tabular-nums"
                            placeholder="0"
                          />
                        )}
                      </td>
                      <td className="text-right px-3 py-2 tabular-nums text-orange-700">
                        {unpaidPlanned ? fmt(unpaidPlanned) : "—"}
                      </td>
                      <td className={`text-right px-4 py-2 tabular-nums font-bold ${net >= 0 ? "text-blue-700" : "text-red-700"}`}>
                        {netSales || unpaidPlanned ? fmt(net) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            For months with actual data, actual sales replace projected. Planned unpaid expenses are included in the projection.
          </p>
        </TabsContent>

        {/* PLANNED EXPENSES TAB */}
        <TabsContent value="expenses" className="mt-4 space-y-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Add Planned Expense</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label className="text-xs">Name</Label><Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Rent, WiFi, Electric…" /></div>
                <div><Label className="text-xs">Amount (₱)</Label><Input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} placeholder="0" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Frequency</Label>
                  <Select value={newFreq} onValueChange={(v) => setNewFreq(v ?? "monthly")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly">Monthly (recurring)</SelectItem>
                      <SelectItem value="one_time">One-time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {newFreq === "one_time" && (
                  <div>
                    <Label className="text-xs">Month</Label>
                    <Select value={newMonth} onValueChange={(v) => setNewMonth(v ?? "")}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {MONTHS.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div><Label className="text-xs">Due Date (optional)</Label><Input type="date" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} /></div>
              </div>
              <Button onClick={addPlannedExpense}>
                <PlusCircle className="h-4 w-4 mr-2" /> Add Expense
              </Button>
            </CardContent>
          </Card>

          {/* Expense list */}
          <div className="space-y-2">
            {loading ? <p className="text-muted-foreground text-sm">Loading…</p> : planned.length === 0 ? (
              <p className="text-sm text-muted-foreground">No planned expenses yet.</p>
            ) : (
              planned.map((pe) => (
                <div key={pe.id} className={`bg-white rounded-lg border p-3 flex items-center justify-between ${pe.is_paid ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-3">
                    <button onClick={() => togglePaid(pe)} className={pe.is_paid ? "text-green-600" : "text-muted-foreground hover:text-green-600"}>
                      <CheckCircle className="h-5 w-5" />
                    </button>
                    <div>
                      <p className={`font-medium text-sm ${pe.is_paid ? "line-through" : ""}`}>{pe.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {pe.frequency === "monthly" ? "Monthly" : `One-time · ${pe.month ? MONTHS[pe.month - 1] : ""}`}
                        {pe.due_date ? ` · Due ${pe.due_date}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium tabular-nums">{fmt(pe.amount)}</span>
                    {pe.is_paid ? <Badge variant="secondary" className="text-xs">Paid</Badge> : <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">Unpaid</Badge>}
                    <button onClick={() => deletePlanned(pe.id)} className="text-muted-foreground hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        {/* ADS ROI TAB */}
        <TabsContent value="ads" className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Inputs</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div><Label>Meta Ad Spend (₱)</Label><Input type="number" value={adSpend} onChange={(e) => setAdSpend(e.target.value)} placeholder="0" /></div>
                <div><Label>Messages Received</Label><Input type="number" value={messages} onChange={(e) => setMessages(e.target.value)} placeholder="0" /></div>
                <div><Label>Customers Converted</Label><Input type="number" value={converted} onChange={(e) => setConverted(e.target.value)} placeholder="0" /></div>
                <div><Label>Average Sale Value (₱)</Label><Input type="number" value={avgSale} onChange={(e) => setAvgSale(e.target.value)} placeholder="0" /></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Results</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground">Conversion Rate</p>
                  <p className="text-2xl font-bold">{convRate.toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Cost per Message</p>
                  <p className="text-xl font-bold">{fmt(costPerMsg)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Cost per Customer</p>
                  <p className="text-xl font-bold">{fmt(costPerCustomer)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Projected Revenue (at this spend)</p>
                  <p className="text-2xl font-bold text-green-600">{fmt(projectedRevenue)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Return on Ad Spend (ROAS)</p>
                  <p className="text-xl font-bold text-blue-600">
                    {adSpendNum ? (projectedRevenue / adSpendNum).toFixed(1) + "x" : "—"}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Scale table */}
          {adSpendNum > 0 && costPerCustomer > 0 && avgSaleNum > 0 && (
            <Card className="mt-4">
              <CardHeader><CardTitle className="text-sm">Revenue at Different Spend Levels</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead><tr className="border-b"><th className="text-left py-1">Ad Spend</th><th className="text-right py-1">Customers</th><th className="text-right py-1">Revenue</th><th className="text-right py-1">ROAS</th></tr></thead>
                  <tbody>
                    {[0.5, 1, 1.5, 2, 3].map((mult) => {
                      const spend = adSpendNum * mult;
                      const cust = spend / costPerCustomer;
                      const rev = cust * avgSaleNum;
                      return (
                        <tr key={mult} className={`border-b ${mult === 1 ? "bg-blue-50 font-medium" : ""}`}>
                          <td className="py-1.5 tabular-nums">{fmt(spend)}</td>
                          <td className="text-right py-1.5 tabular-nums">{Math.round(cust)}</td>
                          <td className="text-right py-1.5 tabular-nums text-green-700">{fmt(rev)}</td>
                          <td className="text-right py-1.5 tabular-nums">{(rev / spend).toFixed(1)}x</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
