import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicOrder } from "@/modules/ordering/service";
import { OrderTracker } from "@/components/customer/OrderTracker";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "متابعة الطلب",
  robots: { index: false, follow: false }
};

export default async function OrderPage({
  params
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const order = await getPublicOrder(token);
  if (!order) notFound();
  return <OrderTracker token={token} initialOrder={order} />;
}
