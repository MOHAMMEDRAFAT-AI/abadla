"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Mail, ArrowLeft } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "تعذّر تسجيل الدخول");
      }
      router.push("/cashier");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "تعذّر تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  }

  function fill(kind: "cashier" | "admin") {
    setEmail(kind === "cashier" ? "cashier@alabdaleh.sa" : "admin@alabdaleh.sa");
    setPassword(kind === "cashier" ? "Cashier@1234" : "Admin@1234");
    setError(null);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="email" className="label mb-1.5 block">
          البريد الإلكتروني
        </label>
        <div className="relative">
          <Mail className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/30" />
          <input
            id="email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@alabdaleh.sa"
            className="field pr-11 text-left"
            dir="ltr"
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="label mb-1.5 block">
          كلمة المرور
        </label>
        <div className="relative">
          <LockKeyhole className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/30" />
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className="field px-11 text-left"
            dir="ltr"
          />
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            className="absolute left-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink/35 hover:bg-ink/5 hover:text-ink"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl bg-sumac/10 px-3 py-2.5 text-xs font-semibold text-sumac">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={loading} className="btn-saffron w-full justify-between">
        <span>{loading ? "جارٍ الدخول…" : "دخول لوحة الكاشير"}</span>
        <ArrowLeft className="h-4 w-4" />
      </button>

      <div className="rounded-2xl border border-dashed border-ink/15 bg-white/40 p-3">
        <p className="mb-2 text-center text-[10px] font-semibold text-ink/40">
          حسابات تجريبية جاهزة
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => fill("cashier")}
            className="rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/70 transition hover:border-saffron hover:text-ink"
          >
            كاشير
          </button>
          <button
            type="button"
            onClick={() => fill("admin")}
            className="rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/70 transition hover:border-saffron hover:text-ink"
          >
            مدير النظام
          </button>
        </div>
      </div>
    </form>
  );
}
