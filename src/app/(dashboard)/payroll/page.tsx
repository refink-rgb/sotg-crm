"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PlusCircle } from "lucide-react";
import { toast } from "sonner";

const MONTHS_LABELS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const CURRENT_YEAR = new Date().getFullYear();

type Employee = {
  id: string;
  name: string;
  basic_salary: number;
  commission_type: "per_head" | "percentage" | "both" | "none";
  per_head_rate: number;
  pct_rate: number;
};

type CashAdvance = {
  id: string;
  amount: number;
  date: string;
  notes: string | null;
};

type PayrollCalc = {
  employee: Employee;
  totalSalesBase: number;
  headCount: number;
  excludedSales: number;
  serviceChargeTotal: number;
  netCommissionBase: number;
  commissionEarned: number;
  serviceChargePaid: number;
  cashAdvances: CashAdvance[];
  totalCA: number;
  paidAmount: number;
  totalEarned: number;
  balanceRemaining: number;
};

export default function PayrollPage() {
  const { currentBranch } = useBranch();
  const supabase = createClient();

  const today = new Date();
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [year, setYear] = useState(today.getFullYear());
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [calcs, setCalcs] = useState<PayrollCalc[]>([]);
  const [loading, setLoading] = useState(false);
  // service charge pool: which employees are in it
  const [scPool, setScPool] = useState<Set<string>>(new Set());
  // excluded stylists per employee being computed (employeeId → Set of excluded stylist IDs)
  const [exclusions, setExclusions] = useState<Record<string, Set<string>>>({});
  // paid amounts (editable)
  const [paidAmounts, setPaidAmounts] = useState<Record<string, string>>({});
  // CA dialog
  const [caEmployee, setCaEmployee] = useState<Employee | null>(null);
  const [caAmount, setCaAmount] = useState("");
  const [caDate, setCaDate] = useState(new Date().toISOString().split("T")[0]);
  const [caNotes, setCaNotes] = useState("");

  useEffect(() => {
    if (!currentBranch) return;
    loadEmployees();
  }, [currentBranch]);

  useEffect(() => {
    if (employees.length > 0) compute();
  }, [employees, month, year, scPool, exclusions]);

  async function loadEmployees() {
    const { data } = await supabase
      .from("employees")
      .select("id, name, basic_salary, commission_type, per_head_rate, pct_rate")
      .eq("branch_id", currentBranch!.id)
      .eq("is_active", true)
      .order("name");
    const emps = (data as Employee[]) ?? [];
    setEmployees(emps);
    // Default: all employees in SC pool
    setScPool(new Set(emps.map((e) => e.id)));
  }

  async function compute() {
    if (!currentBranch || employees.length === 0) return;
    setLoading(true);

    const start = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const end = `${year}-${String(month + 1).padStart(2, "0")}-31`;

    // All sales transactions this month
    const { data: txData } = await supabase
      .from("transactions")
      .select("id, amount, employee_id")
      .eq("branch_id", currentBranch!.id)
      .eq("type", "sale")
      .gte("date", start)
      .lte("date", end);

    const allSales = txData ?? [];

    // All CAs this month
    const { data: caData } = await supabase
      .from("cash_advances")
      .select("id, employee_id, amount, date, notes")
      .eq("branch_id", currentBranch!.id)
      .eq("month", month + 1)
      .eq("year", year);

    const caByEmployee: Record<string, CashAdvance[]> = {};
    for (const ca of caData ?? []) {
      if (!caByEmployee[ca.employee_id]) caByEmployee[ca.employee_id] = [];
      caByEmployee[ca.employee_id].push(ca);
    }

    // Saved paid amounts
    const { data: payrollData } = await supabase
      .from("payroll_records")
      .select("employee_id, paid_amount")
      .eq("branch_id", currentBranch!.id)
      .eq("month", month + 1)
      .eq("year", year);

    const savedPaid: Record<string, number> = {};
    for (const pr of payrollData ?? []) {
      savedPaid[pr.employee_id] = pr.paid_amount;
    }

    const totalSales = allSales.reduce((s, t) => s + t.amount, 0);
    // Service charge: ₱100 per sale ≥ ₱3,000
    const qualifyingSales = allSales.filter((t) => t.amount >= 3000);
    const totalServiceCharge = qualifyingSales.length * 100;
    const poolSize = scPool.size;
    const scPerEmployee = poolSize > 0 ? totalServiceCharge / poolSize : 0;

    const results: PayrollCalc[] = employees.map((emp) => {
      const cas = caByEmployee[emp.id] ?? [];
      const totalCA = cas.reduce((s, c) => s + c.amount, 0);
      const excludedIds = exclusions[emp.id] ?? new Set();

      // Per-head: count sales tagged to this employee
      const mySales = allSales.filter((t) => t.employee_id === emp.id);
      const headCount = mySales.length;

      // For percentage: start with ALL sales, deduct excluded stylists' sales, deduct SC
      const excludedSalesAmount = allSales
        .filter((t) => excludedIds.has(t.employee_id ?? ""))
        .reduce((s, t) => s + t.amount, 0);

      const netBase = Math.max(0, totalSales - excludedSalesAmount - totalServiceCharge);

      let commission = 0;
      if (emp.commission_type === "per_head") {
        commission = headCount * emp.per_head_rate;
      } else if (emp.commission_type === "percentage") {
        commission = netBase * emp.pct_rate;
      } else if (emp.commission_type === "both") {
        commission = headCount * emp.per_head_rate + netBase * emp.pct_rate;
      }

      const scPaid = scPool.has(emp.id) ? scPerEmployee : 0;
      const totalEarned = emp.basic_salary + commission + scPaid;
      const paid = savedPaid[emp.id] ?? 0;

      return {
        employee: emp,
        totalSalesBase: totalSales,
        headCount,
        excludedSales: excludedSalesAmount,
        serviceChargeTotal: totalServiceCharge,
        netCommissionBase: netBase,
        commissionEarned: commission,
        serviceChargePaid: scPaid,
        cashAdvances: cas,
        totalCA,
        paidAmount: paid,
        totalEarned,
        balanceRemaining: totalEarned - totalCA - paid,
      };
    });

    setCalcs(results);
    const initPaid: Record<string, string> = {};
    for (const r of results) {
      if (!paidAmounts[r.employee.id]) initPaid[r.employee.id] = String(r.paidAmount);
    }
    setPaidAmounts((p) => ({ ...initPaid, ...p }));
    setLoading(false);
  }

  function toggleSCPool(id: string) {
    setScPool((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleExclusion(empId: string, excludeId: string) {
    setExclusions((prev) => {
      const current = new Set(prev[empId] ?? []);
      current.has(excludeId) ? current.delete(excludeId) : current.add(excludeId);
      return { ...prev, [empId]: current };
    });
  }

  async function savePaid(empId: string) {
    const paid = parseFloat(paidAmounts[empId] ?? "0") || 0;
    const calc = calcs.find((c) => c.employee.id === empId);
    if (!calc || !currentBranch) return;

    await supabase
      .from("payroll_records")
      .upsert({
        branch_id: currentBranch.id,
        employee_id: empId,
        month: month + 1,
        year,
        basic: calc.employee.basic_salary,
        total_sales_base: calc.totalSalesBase,
        excluded_stylist_sales: calc.excludedSales,
        service_charge_deduction: calc.serviceChargeTotal,
        net_commission_base: calc.netCommissionBase,
        commission_earned: calc.commissionEarned,
        service_charge_paid: calc.serviceChargePaid,
        total_ca: calc.totalCA,
        total_earned: calc.totalEarned,
        paid_amount: paid,
        balance_remaining: calc.totalEarned - calc.totalCA - paid,
        updated_at: new Date().toISOString(),
      }, { onConflict: "branch_id,employee_id,month,year" });

    toast.success("Payment saved");
    compute();
  }

  async function addCA() {
    if (!caEmployee || !caAmount || !currentBranch) return;
    await supabase.from("cash_advances").insert({
      branch_id: currentBranch.id,
      employee_id: caEmployee.id,
      amount: parseFloat(caAmount),
      date: caDate,
      notes: caNotes || null,
      month: month + 1,
      year,
    });
    setCaAmount(""); setCaNotes("");
    toast.success("Cash advance saved");
    compute();
  }

  function fmt(n: number) { return "₱" + Math.round(n).toLocaleString("en-PH"); }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Payroll</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <div className="flex gap-2">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-36 bg-white"><SelectValue /></SelectTrigger>
            <SelectContent>
              {MONTHS_LABELS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-24 bg-white"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[CURRENT_YEAR - 1, CURRENT_YEAR].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Service Charge Pool */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Service Charge Pool (₱100 per sale ≥ ₱3,000)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-2">
            Check the employees who share the service charge pool this month.
          </p>
          <div className="flex flex-wrap gap-4">
            {employees.map((emp) => (
              <label key={emp.id} className="flex items-center gap-2 cursor-pointer">
                <Checkbox checked={scPool.has(emp.id)} onCheckedChange={() => toggleSCPool(emp.id)} />
                <span className="text-sm">{emp.name}</span>
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Per-employee cards */}
      {loading ? (
        <p className="text-muted-foreground">Calculating…</p>
      ) : (
        <div className="space-y-4">
          {calcs.map((calc) => (
            <Card key={calc.employee.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{calc.employee.name}</CardTitle>
                  <span className="text-xs text-muted-foreground capitalize">
                    {calc.employee.commission_type === "per_head"
                      ? `₱${calc.employee.per_head_rate}/head`
                      : calc.employee.commission_type === "percentage"
                      ? `${(calc.employee.pct_rate * 100).toFixed(0)}% of sales`
                      : calc.employee.commission_type === "both"
                      ? `₱${calc.employee.per_head_rate}/head + ${(calc.employee.pct_rate * 100).toFixed(0)}%`
                      : "No commission"}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Commission exclusion selector */}
                {(calc.employee.commission_type === "percentage" || calc.employee.commission_type === "both") && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Exclude other stylists from commission base:</p>
                    <div className="flex flex-wrap gap-3">
                      {employees.filter((e) => e.id !== calc.employee.id).map((other) => (
                        <label key={other.id} className="flex items-center gap-1.5 cursor-pointer">
                          <Checkbox
                            checked={exclusions[calc.employee.id]?.has(other.id) ?? false}
                            onCheckedChange={() => toggleExclusion(calc.employee.id, other.id)}
                          />
                          <span className="text-xs">{other.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Calculation breakdown */}
                <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Basic Salary</span>
                    <span className="font-medium tabular-nums">{fmt(calc.employee.basic_salary)}</span>
                  </div>

                  {calc.employee.commission_type !== "none" && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Total Branch Sales</span>
                        <span className="tabular-nums">{fmt(calc.totalSalesBase)}</span>
                      </div>
                      {calc.excludedSales > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>− Excluded Stylist Sales</span>
                          <span className="tabular-nums">({fmt(calc.excludedSales)})</span>
                        </div>
                      )}
                      {calc.serviceChargeTotal > 0 && (
                        <div className="flex justify-between text-red-600">
                          <span>− Service Charge Deduction</span>
                          <span className="tabular-nums">({fmt(calc.serviceChargeTotal)})</span>
                        </div>
                      )}
                      <div className="flex justify-between font-medium">
                        <span className="text-muted-foreground">Net Commission Base</span>
                        <span className="tabular-nums">{fmt(calc.netCommissionBase)}</span>
                      </div>
                      {calc.employee.commission_type !== "percentage" && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Per-Head ({calc.headCount} customers)</span>
                          <span className="tabular-nums">{fmt(calc.employee.per_head_rate * calc.headCount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Commission Earned</span>
                        <span className="font-medium tabular-nums">{fmt(calc.commissionEarned)}</span>
                      </div>
                    </>
                  )}

                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Service Charge (share)</span>
                    <span className="tabular-nums">{scPool.has(calc.employee.id) ? fmt(calc.serviceChargePaid) : "—"}</span>
                  </div>
                </div>

                <Separator />

                <div className="flex justify-between font-bold text-base">
                  <span>Total Earned</span>
                  <span className="tabular-nums text-green-700">{fmt(calc.totalEarned)}</span>
                </div>

                {/* Cash Advances */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-muted-foreground">Cash Advances (CA)</span>
                    <Dialog>
                      <DialogTrigger
                        render={<button className="text-xs text-primary hover:underline flex items-center gap-1" onClick={() => setCaEmployee(calc.employee)} />}
                      >
                        <PlusCircle className="h-3 w-3" /> Add CA
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add Cash Advance — {caEmployee?.name}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3 mt-2">
                          <div><Label className="text-xs">Date</Label><Input type="date" value={caDate} onChange={(e) => setCaDate(e.target.value)} /></div>
                          <div><Label className="text-xs">Amount (₱)</Label><Input type="number" value={caAmount} onChange={(e) => setCaAmount(e.target.value)} placeholder="0" /></div>
                          <div><Label className="text-xs">Notes</Label><Input value={caNotes} onChange={(e) => setCaNotes(e.target.value)} placeholder="Optional" /></div>
                          <Button onClick={addCA} className="w-full">Save Cash Advance</Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                  {calc.cashAdvances.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No cash advances this month.</p>
                  ) : (
                    <div className="space-y-1">
                      {calc.cashAdvances.map((ca) => (
                        <div key={ca.id} className="flex justify-between text-sm">
                          <span className="text-muted-foreground">{ca.date} {ca.notes ? `· ${ca.notes}` : ""}</span>
                          <span className="text-red-600 tabular-nums">({fmt(ca.amount)})</span>
                        </div>
                      ))}
                      <div className="flex justify-between font-medium text-sm">
                        <span>Total CA</span>
                        <span className="text-red-600 tabular-nums">({fmt(calc.totalCA)})</span>
                      </div>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Paid amount + balance */}
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <Label className="text-xs text-muted-foreground">Amount Paid (₱)</Label>
                    <Input
                      type="number"
                      value={paidAmounts[calc.employee.id] ?? ""}
                      onChange={(e) => setPaidAmounts((p) => ({ ...p, [calc.employee.id]: e.target.value }))}
                      className="mt-0.5"
                    />
                  </div>
                  <Button variant="outline" size="sm" className="mt-5" onClick={() => savePaid(calc.employee.id)}>
                    Save
                  </Button>
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">Balance Remaining</p>
                    <p className={`text-xl font-bold mt-0.5 tabular-nums ${calc.balanceRemaining > 0 ? "text-orange-600" : "text-green-600"}`}>
                      {fmt(Math.max(0, calc.totalEarned - calc.totalCA - (parseFloat(paidAmounts[calc.employee.id] ?? "0") || 0)))}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
