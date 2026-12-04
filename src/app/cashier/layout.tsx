import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { CashierNav } from "@/components/cashier/CashierNav";

export const dynamic = "force-dynamic";

export default async function CashierLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!user.permissions.includes("order:read")) redirect("/login");

  return (
    <div className="min-h-dvh bg-[#f1ebdd]">
      <CashierNav user={{ name: user.name, roles: user.roles, permissions: user.permissions }} />
      {children}
    </div>
  );
}
