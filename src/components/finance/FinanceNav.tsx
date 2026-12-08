"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeftRight,
  CalendarCheck2,
  ClipboardList,
  LayoutDashboard,
  ReceiptText,
  Settings2,
  Wallet
} from "lucide-react";

export function FinanceNav({ canManage }: { canManage: boolean }) {
  const pathname = usePathname();

  const links = [
    { href: "/cashier/finance", label: "الملخص المالي", icon: LayoutDashboard },
    { href: "/cashier/finance/cash", label: "الصندوق", icon: Wallet },
    { href: "/cashier/finance/shifts", label: "الورديات والمسؤولية", icon: ClipboardList },
    { href: "/cashier/finance/expenses", label: "المصروفات", icon: ReceiptText },
    { href: "/cashier/finance/transactions", label: "الحركات المالية", icon: ArrowLeftRight },
    { href: "/cashier/finance/reports", label: "التقارير", icon: CalendarCheck2 },
    { href: "/cashier/finance/closing", label: "إغلاق اليوم", icon: CalendarCheck2 },
    ...(canManage
      ? [{ href: "/cashier/finance/settings", label: "الإعدادات", icon: Settings2 }]
      : [])
  ];

  return (
    <div className="scroll-x border-b border-ink/10 bg-white/60">
      <nav className="mx-auto flex max-w-[1500px] items-center gap-1 px-4 py-2 sm:px-6">
        {links.map((link) => {
          const active =
            link.href === "/cashier/finance"
              ? pathname === "/cashier/finance"
              : pathname.startsWith(link.href);
          const Icon = link.icon;
          return (
            <a
              key={link.href}
              href={link.href}
              className={clsx(
                "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold transition",
                active
                  ? "bg-ink text-saffron"
                  : "text-ink/55 hover:bg-ink/5 hover:text-ink"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {link.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
