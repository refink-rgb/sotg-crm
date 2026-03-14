"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlusCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Employee = { id: string; name: string };
type Customer = { id: string; name: string; phone: string | null };

const SERVICES = ["Basic", "Regular", "Protein", "Botox", "Brazilian", "Balayage", "Highlights", "Other"];
const EXPENSE_CATEGORIES = ["Rent", "Utilities", "WiFi", "Food", "Supplies", "Salary", "Other"];

type SaleRow = {
  customer_name: string;
  customer_phone: string;
  location: string;
  amount: string;
  services: string[];
  employee_id: string;
  customer_id: string | null;
};

function newSaleRow(): SaleRow {
  return { customer_name: "", customer_phone: "", location: "", amount: "", services: [], employee_id: "", customer_id: null };
}

export default function NewTransactionPage() {
  const { currentBranch } = useBranch();
  const router = useRouter();
  const supabase = createClient();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [saving, setSaving] = useState(false);

  // Sale state
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [rows, setRows] = useState<SaleRow[]>([newSaleRow()]);

  // Expense state
  const [expDate, setExpDate] = useState(new Date().toISOString().split("T")[0]);
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState("");
  const [expNotes, setExpNotes] = useState("");

  useEffect(() => {
    if (!currentBranch) return;
    supabase.from("employees").select("id, name").eq("branch_id", currentBranch.id).eq("is_active", true).then(({ data }) => setEmployees(data ?? []));
    supabase.from("customers").select("id, name, phone").eq("branch_id", currentBranch.id).order("name").then(({ data }) => setCustomers(data ?? []));
  }, [currentBranch]);

  function updateRow(i: number, key: keyof SaleRow, value: string | string[] | null) {
    setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, [key]: value } : r));
  }

  function onCustomerNameChange(i: number, val: string) {
    updateRow(i, "customer_name", val);
    // Auto-fill phone/location if name matches existing customer
    const match = customers.find((c) => c.name.toLowerCase() === val.toLowerCase());
    if (match) {
      updateRow(i, "customer_id", match.id);
      if (match.phone) updateRow(i, "customer_phone", match.phone);
    } else {
      updateRow(i, "customer_id", null);
    }
  }

  function toggleService(i: number, svc: string) {
    const current = rows[i].services;
    const next = current.includes(svc) ? current.filter((s) => s !== svc) : [...current, svc];
    updateRow(i, "services", next);
  }

  async function saveSales() {
    if (!currentBranch) return;
    const valid = rows.filter((r) => r.customer_name && parseFloat(r.amount) > 0);
    if (!valid.length) { toast.error("Add at least one valid sale row"); return; }

    setSaving(true);

    for (const row of valid) {
      let customerId = row.customer_id;

      // Upsert customer
      if (!customerId) {
        const { data } = await supabase
          .from("customers")
          .insert({ branch_id: currentBranch.id, name: row.customer_name, phone: row.customer_phone || null, location: row.location || null })
          .select("id")
          .single();
        customerId = data?.id ?? null;
      } else {
        // Update last_visit_at
        await supabase.from("customers").update({ last_visit_at: new Date().toISOString() }).eq("id", customerId);
      }

      await supabase.from("transactions").insert({
        branch_id: currentBranch.id,
        date,
        type: "sale",
        amount: parseFloat(row.amount),
        services: row.services.length ? row.services : null,
        customer_id: customerId,
        employee_id: row.employee_id || null,
        source: "manual_entry",
      });
    }

    toast.success(`${valid.length} sale(s) saved`);
    setSaving(false);
    router.push("/transactions");
  }

  async function saveExpense() {
    if (!currentBranch) return;
    if (!expAmount || parseFloat(expAmount) <= 0) { toast.error("Enter a valid amount"); return; }

    setSaving(true);
    await supabase.from("transactions").insert({
      branch_id: currentBranch.id,
      date: expDate,
      type: "expense",
      amount: parseFloat(expAmount),
      category: expCategory || null,
      notes: expNotes || null,
      source: "manual_entry",
    });

    toast.success("Expense saved");
    setSaving(false);
    router.push("/transactions");
  }

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Manual Entry</h1>
        <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
      </div>

      <Tabs defaultValue="sales">
        <TabsList>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="expense">Expense</TabsTrigger>
        </TabsList>

        {/* SALES TAB */}
        <TabsContent value="sales" className="space-y-3 mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Date</CardTitle>
            </CardHeader>
            <CardContent>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="max-w-xs" />
            </CardContent>
          </Card>

          {rows.map((row, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Customer #{i + 1}</CardTitle>
                  {rows.length > 1 && (
                    <button onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Customer Name *</Label>
                    <Input
                      list={`customers-${i}`}
                      value={row.customer_name}
                      onChange={(e) => onCustomerNameChange(i, e.target.value)}
                      placeholder="Name"
                    />
                    <datalist id={`customers-${i}`}>
                      {customers.map((c) => <option key={c.id} value={c.name} />)}
                    </datalist>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Phone</Label>
                    <Input value={row.customer_phone} onChange={(e) => updateRow(i, "customer_phone", e.target.value)} placeholder="09XX" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">City / Location</Label>
                    <Input value={row.location} onChange={(e) => updateRow(i, "location", e.target.value)} placeholder="Mabalacat City" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Amount (₱) *</Label>
                    <Input type="number" value={row.amount} onChange={(e) => updateRow(i, "amount", e.target.value)} placeholder="0" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Stylist</Label>
                    <Select value={row.employee_id} onValueChange={(v) => updateRow(i, "employee_id", v)}>
                      <SelectTrigger><SelectValue placeholder="Select stylist" /></SelectTrigger>
                      <SelectContent>
                        {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Services</Label>
                  <div className="flex flex-wrap gap-2">
                    {SERVICES.map((svc) => (
                      <button
                        key={svc}
                        type="button"
                        onClick={() => toggleService(i, svc)}
                        className={`px-3 py-1 rounded-full text-xs border transition-colors ${row.services.includes(svc) ? "bg-primary text-primary-foreground border-primary" : "bg-white hover:bg-gray-50 border-gray-200"}`}
                      >
                        {svc}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          <Button variant="outline" onClick={() => setRows((p) => [...p, newSaleRow()])}>
            <PlusCircle className="h-4 w-4 mr-2" /> Add another customer
          </Button>

          <div className="flex gap-2 pt-2">
            <Button onClick={saveSales} disabled={saving}>{saving ? "Saving…" : `Save ${rows.filter(r => r.customer_name).length} sale(s)`}</Button>
            <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
          </div>
        </TabsContent>

        {/* EXPENSE TAB */}
        <TabsContent value="expense" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Expense</CardTitle>
              <CardDescription>Enter a single expense line item</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Date *</Label>
                  <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Amount (₱) *</Label>
                  <Input type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="0" />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={expCategory} onValueChange={(v) => setExpCategory(v ?? "")}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Notes</Label>
                <Textarea value={expNotes} onChange={(e) => setExpNotes(e.target.value)} placeholder="What was this expense for?" rows={2} />
              </div>
              <div className="flex gap-2">
                <Button onClick={saveExpense} disabled={saving}>{saving ? "Saving…" : "Save Expense"}</Button>
                <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
