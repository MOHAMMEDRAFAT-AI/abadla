"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { BookOpen, Grid3X3, LayoutList, LogOut, ShieldCheck, Truck, Wallet } from "lucide-react";
import { Brand } from "@/components/ui";

export function CashierNav({
  user
}: {
  user: { name: string; roles: string[]; permissions: string[] };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const canManageCatalog = user.permissions.includes("catalog:manage");
  const canViewFinance = user.permissions.includes("finance:view");
  const roleLabel = user.roles.includes("ADMIN") ? "مدير النظام" : "كاشير";

  const links = [
    { href: "/cashier/tables", label: "الطاولات والكاشير", icon: Grid3X3, show: true },
    { href: "/cashier", label: "الطلبات", icon: LayoutList, show: true },
    { href: "/cashier/delivery", label: "التوصيل", icon: Truck, show: true },
    { href: "/cashier/menu", label: "قائمة الطعام", icon: BookOpen, show: canManageCatalog },
    { href: "/cashier/finance", label: "الإدارة المالية", icon: Wallet, show: canViewFinance }
  ];

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-toum/10 bg-ink text-toum">
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6">
        <Brand compact />

        <nav className="mr-2 flex items-center gap-1 sm:mr-6">
          {links
            .filter((link) => link.show)
            .map((link) => {
              const active =
                link.href === "/cashier"
                  ? pathname === "/cashier" || pathname.startsWith("/cashier/orders")
                  : pathname.startsWith(link.href);
              const Icon = link.icon;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={clsx(
                    "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition",
                    active
                      ? "bg-toum/10 text-saffron"
                      : "text-toum/50 hover:bg-toum/5 hover:text-toum"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{link.label}</span>
                </a>
              );
            })}
        </nav>

        <div className="mr-auto flex items-center gap-3">
          <div className="hidden text-left sm:block">
            <p className="text-xs font-bold leading-tight">{user.name}</p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-toum/40">
              <ShieldCheck className="h-2.5 w-2.5" /> {roleLabel}
            </p>
          </div>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-saffron text-xs font-bold text-ink">
            {user.name.trim().charAt(0)}
          </span>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            aria-label="تسجيل الخروج"
            className="grid h-9 w-9 place-items-center rounded-xl border border-toum/12 text-toum/50 transition hover:border-sumac/50 hover:text-sumac disabled:opacity-40"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
