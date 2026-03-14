"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Upload, PlusCircle, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

type Transaction = {
  id: string;
  date: string;
  type: "sale" | "expense";
  amount: number;
  category: string | null;
  notes: string | null;
  services: string[] | null;
  source: string;
  customers: { name: string } | null;
  employees: { name: string } | null;
};

export default function TransactionsPage() {
  const { currentBranch } = useBranch();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "sale" | "expense">("all");
  const supabase = createClient();

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch]);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("transactions")
      .select("*, customers(name), employees(name)")
      .eq("branch_id", currentBranch!.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    setTransactions((data as Transaction[]) ?? []);
    setLoading(false);
  }

  async function deleteTransaction(id: string) {
    if (!confirm("Delete this transaction?")) return;
    await supabase.from("transactions").delete().eq("id", id);
    toast.success("Transaction deleted");
    load();
  }

  const filtered = transactions.filter((t) => {
    const matchesType = typeFilter === "all" || t.type === typeFilter;
    const s = search.toLowerCase();
    const matchesSearch =
      !s ||
      t.notes?.toLowerCase().includes(s) ||
      t.customers?.name.toLowerCase().includes(s) ||
      t.category?.toLowerCase().includes(s) ||
      t.services?.join(" ").toLowerCase().includes(s);
    return matchesType && matchesSearch;
  });

  const totalSales = filtered.filter((t) => t.type === "sale").reduce((s, t) => s + t.amount, 0);
  const totalExpenses = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  function fmt(n: number) {
    return "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 0 });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Transactions</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/transactions/upload" className={cn(buttonVariants({ variant: "outline" }))}>
            <Upload className="h-4 w-4 mr-2" />
            Upload Image
          </Link>
          <Link href="/transactions/new" className={cn(buttonVariants())}>
            <PlusCircle className="h-4 w-4 mr-2" />
            Manual Entry
          </Link>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total Sales (filtered)</p>
          <p className="text-xl font-bold text-green-600">{fmt(totalSales)}</p>
        </div>
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total Expenses (filtered)</p>
          <p className="text-xl font-bold text-red-600">{fmt(totalExpenses)}</p>
        </div>
        <div className="bg-white rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Gross Profit (filtered)</p>
          <p className={`text-xl font-bold ${totalSales - totalExpenses >= 0 ? "text-blue-600" : "text-red-600"}`}>
            {fmt(totalSales - totalExpenses)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <Input
          placeholder="Search customer, notes, service…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs bg-white"
        />
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
          <SelectTrigger className="w-36 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="sale">Sales only</SelectItem>
            <SelectItem value="expense">Expenses only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Customer / Notes</TableHead>
              <TableHead>Services / Category</TableHead>
              <TableHead>Stylist</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="w-8"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No transactions found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="text-sm tabular-nums">
                    {format(new Date(t.date), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.type === "sale" ? "default" : "destructive"} className="text-xs">
                      {t.type}
                    </Badge>
                  </TableCell>
                  <TableCell className={`font-medium tabular-nums ${t.type === "sale" ? "text-green-700" : "text-red-700"}`}>
                    {fmt(t.amount)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {t.customers?.name ?? t.notes ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {t.type === "sale"
                      ? (t.services?.join(", ") ?? "—")
                      : (t.category ?? "—")}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {t.employees?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">
                      {t.source === "image_upload" ? "📷 Image" : "✏️ Manual"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => deleteTransaction(t.id)}
                      className="text-muted-foreground hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
