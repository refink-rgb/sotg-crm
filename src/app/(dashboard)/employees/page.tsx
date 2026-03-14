"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, Pencil, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";

type Employee = {
  id: string;
  name: string;
  basic_salary: number;
  commission_type: "per_head" | "percentage" | "both" | "none";
  per_head_rate: number;
  pct_rate: number;
  is_active: boolean;
};

const EMPTY: Omit<Employee, "id" | "is_active"> = {
  name: "",
  basic_salary: 0,
  commission_type: "none",
  per_head_rate: 0,
  pct_rate: 0,
};

export default function EmployeesPage() {
  const { currentBranch } = useBranch();
  const supabase = createClient();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch]);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("employees")
      .select("id, name, basic_salary, commission_type, per_head_rate, pct_rate, is_active")
      .eq("branch_id", currentBranch!.id)
      .order("name");
    setEmployees((data as Employee[]) ?? []);
    setLoading(false);
  }

  function openAdd() {
    setEditing(null);
    setForm(EMPTY);
    setDialogOpen(true);
  }

  function openEdit(emp: Employee) {
    setEditing(emp);
    setForm({
      name: emp.name,
      basic_salary: emp.basic_salary,
      commission_type: emp.commission_type,
      per_head_rate: emp.per_head_rate,
      pct_rate: emp.pct_rate,
    });
    setDialogOpen(true);
  }

  async function save() {
    if (!form.name.trim() || !currentBranch) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    const payload = {
      branch_id: currentBranch.id,
      name: form.name.trim(),
      basic_salary: Number(form.basic_salary) || 0,
      commission_type: form.commission_type,
      per_head_rate: Number(form.per_head_rate) || 0,
      pct_rate: Number(form.pct_rate) / 100, // user enters %, store as decimal
    };

    if (editing) {
      await supabase.from("employees").update(payload).eq("id", editing.id);
      toast.success("Employee updated");
    } else {
      await supabase.from("employees").insert({ ...payload, is_active: true });
      toast.success("Employee added");
    }
    setSaving(false);
    setDialogOpen(false);
    load();
  }

  async function toggleActive(emp: Employee) {
    await supabase
      .from("employees")
      .update({ is_active: !emp.is_active })
      .eq("id", emp.id);
    toast.success(emp.is_active ? "Employee deactivated" : "Employee reactivated");
    load();
  }

  function commissionLabel(emp: Employee) {
    switch (emp.commission_type) {
      case "per_head":
        return `₱${emp.per_head_rate.toLocaleString()}/customer`;
      case "percentage":
        return `${(emp.pct_rate * 100).toFixed(0)}% of sales`;
      case "both":
        return `₱${emp.per_head_rate.toLocaleString()}/head + ${(emp.pct_rate * 100).toFixed(0)}%`;
      default:
        return "No commission";
    }
  }

  const active = employees.filter((e) => e.is_active);
  const inactive = employees.filter((e) => !e.is_active);

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Employees</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <Button onClick={openAdd}>
          <PlusCircle className="h-4 w-4 mr-2" /> Add Employee
        </Button>
      </div>

      {/* Active employees */}
      {loading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : active.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground text-sm">
            No employees yet. Add your first stylist to start tracking payroll.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {active.map((emp) => (
            <Card key={emp.id}>
              <CardContent className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{emp.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground">
                        Basic: ₱{emp.basic_salary.toLocaleString()}
                      </span>
                      <span className="text-muted-foreground text-xs">·</span>
                      <span className="text-xs text-muted-foreground">{commissionLabel(emp)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs text-green-700 bg-green-50">Active</Badge>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(emp)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => toggleActive(emp)} className="text-muted-foreground hover:text-red-600">
                      <UserX className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Inactive employees */}
      {inactive.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide pt-2">Inactive</p>
          {inactive.map((emp) => (
            <Card key={emp.id} className="opacity-60">
              <CardContent className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium line-through text-muted-foreground">{emp.name}</p>
                    <span className="text-xs text-muted-foreground">Basic: ₱{emp.basic_salary.toLocaleString()}</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => toggleActive(emp)} className="text-green-600">
                    <UserCheck className="h-3.5 w-3.5 mr-1" /> Reactivate
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Employee" : "Add Employee"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Maria Santos"
              />
            </div>

            <div className="space-y-1">
              <Label>Basic Salary (₱ / month)</Label>
              <Input
                type="number"
                value={form.basic_salary || ""}
                onChange={(e) => setForm((f) => ({ ...f, basic_salary: parseFloat(e.target.value) || 0 }))}
                placeholder="0"
              />
            </div>

            <div className="space-y-1">
              <Label>Commission Type</Label>
              <Select
                value={form.commission_type}
                onValueChange={(v) => setForm((f) => ({ ...f, commission_type: v as Employee["commission_type"] }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No commission</SelectItem>
                  <SelectItem value="per_head">Per customer (₱ per head)</SelectItem>
                  <SelectItem value="percentage">% of branch sales</SelectItem>
                  <SelectItem value="both">Both (per head + percentage)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(form.commission_type === "per_head" || form.commission_type === "both") && (
              <div className="space-y-1">
                <Label>Per-Head Rate (₱ per customer)</Label>
                <Input
                  type="number"
                  value={form.per_head_rate || ""}
                  onChange={(e) => setForm((f) => ({ ...f, per_head_rate: parseFloat(e.target.value) || 0 }))}
                  placeholder="0"
                />
              </div>
            )}

            {(form.commission_type === "percentage" || form.commission_type === "both") && (
              <div className="space-y-1">
                <Label>Commission Rate (%)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    value={form.pct_rate > 0 ? (form.pct_rate * 100).toFixed(0) : ""}
                    onChange={(e) => setForm((f) => ({ ...f, pct_rate: parseFloat(e.target.value) / 100 || 0 }))}
                    placeholder="0"
                    className="max-w-[120px]"
                  />
                  <span className="text-sm text-muted-foreground">% of net sales</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  e.g. enter 5 for 5%. This is applied to net branch sales after excluded stylists and service charge deduction.
                </p>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button onClick={save} disabled={saving} className="flex-1">
                {saving ? "Saving…" : editing ? "Save Changes" : "Add Employee"}
              </Button>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
