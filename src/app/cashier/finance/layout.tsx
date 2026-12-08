import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { FinanceNav } from "@/components/finance/FinanceNav";

export const dynamic = "force-dynamic";

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!user.permissions.includes("finance:view")) redirect("/cashier");

  return (
    <div className="min-h-dvh">
      <FinanceNav canManage={user.permissions.includes("finance:manage")} />
      <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
