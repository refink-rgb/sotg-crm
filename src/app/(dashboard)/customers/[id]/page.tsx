"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ArrowLeft } from "lucide-react";
import { format } from "date-fns";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  location: string | null;
  created_at: string;
  last_visit_at: string | null;
};

type Visit = {
  id: string;
  date: string;
  amount: number;
  services: string[] | null;
  employees: { name: string } | null;
};

export default function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { currentBranch } = useBranch();
  const router = useRouter();
  const supabase = createClient();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id || !currentBranch) return;
    load();
  }, [id, currentBranch]);

  async function load() {
    setLoading(true);
    const [{ data: cust }, { data: txs }] = await Promise.all([
      supabase.from("customers").select("*").eq("id", id).single(),
      supabase
        .from("transactions")
        .select("id, date, amount, services, employees(name)")
        .eq("customer_id", id)
        .eq("type", "sale")
        .order("date", { ascending: false }),
    ]);
    setCustomer(cust);
    setVisits((txs as unknown as Visit[]) ?? []);
    setLoading(false);
  }

  if (loading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!customer) return <div className="p-8 text-muted-foreground">Customer not found.</div>;

  const totalSpend = visits.reduce((s, v) => s + v.amount, 0);
  const avgSpend = visits.length ? totalSpend / visits.length : 0;

  const serviceFreq: Record<string, number> = {};
  for (const v of visits) {
    for (const s of v.services ?? []) {
      serviceFreq[s] = (serviceFreq[s] ?? 0) + 1;
    }
  }
  const topService = Object.entries(serviceFreq).sort((a, b) => b[1] - a[1])[0]?.[0];

  function fmt(n: number) { return "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 0 }); }

  return (
    <div className="max-w-3xl space-y-4">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft className="h-4 w-4 mr-1" /> Back
      </Button>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{customer.name}</h1>
          <p className="text-sm text-muted-foreground">
            {customer.phone ?? "No phone"} · {customer.location ?? "No location"}
          </p>
        </div>
        {visits.length >= 10 && <Badge className="bg-yellow-500 text-white">VIP</Badge>}
        {visits.length >= 5 && visits.length < 10 && <Badge variant="secondary">Regular</Badge>}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Total Visits</p>
            <p className="text-2xl font-bold">{visits.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Total Spend</p>
            <p className="text-xl font-bold text-green-600">{fmt(totalSpend)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Avg per Visit</p>
            <p className="text-xl font-bold">{fmt(avgSpend)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Favorite Service</p>
            <p className="text-base font-bold">{topService ?? "—"}</p>
          </CardContent>
        </Card>
      </div>

      {/* Last visit */}
      {customer.last_visit_at && (
        <p className="text-sm text-muted-foreground">
          Last visit: {format(new Date(customer.last_visit_at), "MMMM d, yyyy")}
        </p>
      )}

      {/* Visit History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Visit History</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Services</TableHead>
                <TableHead>Stylist</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visits.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-4 text-muted-foreground">No visits recorded.</TableCell></TableRow>
              ) : (
                visits.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="text-sm tabular-nums">{format(new Date(v.date), "MMM d, yyyy")}</TableCell>
                    <TableCell className="text-sm">{v.services?.join(", ") ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{v.employees?.name ?? "—"}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{fmt(v.amount)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Service breakdown */}
      {Object.keys(serviceFreq).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Services Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {Object.entries(serviceFreq).sort((a, b) => b[1] - a[1]).map(([svc, count]) => (
                <div key={svc} className="flex items-center gap-1.5 bg-gray-100 rounded-full px-3 py-1">
                  <span className="text-sm">{svc}</span>
                  <Badge variant="secondary" className="text-xs">{count}x</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
