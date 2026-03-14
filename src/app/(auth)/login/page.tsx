"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: "#0f0f0f" }}>
      {/* Left panel — brand */}
      <div
        className="hidden lg:flex flex-col justify-between w-96 p-10 flex-shrink-0"
        style={{ backgroundColor: "#0f0f0f", borderRight: "1px solid #2a2a2a" }}
      >
        <div>
          <div className="flex items-center gap-2.5 mb-12">
            <div className="w-1.5 h-7 rounded-sm" style={{ backgroundColor: "#A4C639" }} />
            <span className="text-white font-bold text-lg tracking-wide">Salon On The Go</span>
          </div>
          <h2 className="text-3xl font-bold text-white leading-snug">
            Manage your <span style={{ color: "#A4C639" }}>salon business</span> in one place.
          </h2>
          <p className="mt-4 text-sm" style={{ color: "#6b7280" }}>
            Transactions, P&amp;L, payroll, and forecasting — across all branches.
          </p>
        </div>
        <p className="text-xs" style={{ color: "#444" }}>salononthegoph.com</p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-1.5 h-6 rounded-sm" style={{ backgroundColor: "#A4C639" }} />
            <span className="text-white font-bold">Salon On The Go</span>
          </div>

          <h1 className="text-2xl font-bold text-white mb-1">Sign in</h1>
          <p className="text-sm mb-8" style={{ color: "#6b7280" }}>Access your branch dashboard</p>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium" style={{ color: "#d1d5db" }}>
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@salononthegoph.com"
                required
                className="text-white placeholder:text-gray-600"
                style={{ backgroundColor: "#1a1a1a", borderColor: "#333" }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium" style={{ color: "#d1d5db" }}>
                Password
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="text-white placeholder:text-gray-600"
                style={{ backgroundColor: "#1a1a1a", borderColor: "#333" }}
              />
            </div>

            {error && (
              <p className="text-sm text-red-400 bg-red-950/40 px-3 py-2 rounded border border-red-900">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 px-4 rounded-md text-sm font-semibold transition-opacity disabled:opacity-60"
              style={{ backgroundColor: "#A4C639", color: "#000" }}
            >
              {loading ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
