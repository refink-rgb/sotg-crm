"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";
import { format } from "date-fns";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  location: string | null;
  last_visit_at: string | null;
  visit_count: number;
  total_spend: number;
};

export default function CustomersPage() {
  const { currentBranch } = useBranch();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const supabase = createClient();

  useEffect(() => {
    if (!currentBranch) return;
    load();
  }, [currentBranch]);

  async function load() {
    setLoading(true);
    const { data: rawCustomers } = await supabase
      .from("customers")
      .select("id, name, phone, location, last_visit_at")
      .eq("branch_id", currentBranch!.id)
      .order("name");

    if (!rawCustomers) { setLoading(false); return; }

    // Get transaction aggregates per customer
    const { data: txData } = await supabase
      .from("transactions")
      .select("customer_id, amount")
      .eq("branch_id", currentBranch!.id)
      .eq("type", "sale")
      .not("customer_id", "is", null);

    const agg: Record<string, { count: number; total: number }> = {};
    for (const tx of txData ?? []) {
      if (!agg[tx.customer_id]) agg[tx.customer_id] = { count: 0, total: 0 };
      agg[tx.customer_id].count += 1;
      agg[tx.customer_id].total += tx.amount;
    }

    const enriched: Customer[] = rawCustomers.map((c) => ({
      ...c,
      visit_count: agg[c.id]?.count ?? 0,
      total_spend: agg[c.id]?.total ?? 0,
    }));

    enriched.sort((a, b) => b.total_spend - a.total_spend);
    setCustomers(enriched);
    setLoading(false);
  }

  const filtered = customers.filter((c) => {
    const s = search.toLowerCase();
    return !s || c.name.toLowerCase().includes(s) || c.phone?.includes(s) || c.location?.toLowerCase().includes(s);
  });

  function fmt(n: number) { return "₱" + n.toLocaleString("en-PH"); }

  function loyaltyBadge(visits: number) {
    if (visits >= 10) return <Badge className="bg-yellow-500 text-white text-xs">VIP</Badge>;
    if (visits >= 5) return <Badge variant="secondary" className="text-xs">Regular</Badge>;
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Customers</h1>
          <p className="text-sm text-muted-foreground">{currentBranch?.name} · {customers.length} customers</p>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search name, phone, city…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-white"
        />
      </div>

      <div className="bg-white rounded-lg border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">Visits</TableHead>
              <TableHead className="text-right">Total Spend</TableHead>
              <TableHead>Last Visit</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No customers found.</TableCell></TableRow>
            ) : (
              filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {c.name}
                      {loyaltyBadge(c.visit_count)}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.phone ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.location ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.visit_count}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{fmt(c.total_spend)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {c.last_visit_at ? format(new Date(c.last_visit_at), "MMM d, yyyy") : "—"}
                  </TableCell>
                  <TableCell>
                    <Link href={`/customers/${c.id}`} className="text-xs text-primary hover:underline">
                      View →
                    </Link>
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
