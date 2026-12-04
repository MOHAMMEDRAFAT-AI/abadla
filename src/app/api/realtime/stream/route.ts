import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Snapshot = { key: string; data: Record<string, unknown> };

async function cashierSnapshot(branchId: string): Promise<Snapshot> {
  const [pending, confirmed, latest] = await Promise.all([
    db.order.count({ where: { branchId, status: "PENDING_CONFIRMATION" } }),
    db.order.count({ where: { branchId, status: "CONFIRMED" } }),
    db.order.aggregate({
      where: { branchId, status: { in: ["PENDING_CONFIRMATION", "CONFIRMED"] } },
      _max: { updatedAt: true }
    })
  ]);
  const max = latest._max.updatedAt?.toISOString() ?? "none";
  return {
    key: `${pending}|${confirmed}|${max}`,
    data: { pending, confirmed, updatedAt: max }
  };
}

async function orderSnapshot(token: string): Promise<Snapshot | null> {
  const order = await db.order.findUnique({
    where: { publicToken: token },
    select: {
      status: true,
      updatedAt: true,
      confirmedAt: true,
      deliveredAt: true,
      invoice: { select: { version: true, totalMinor: true } }
    }
  });
  if (!order) return null;
  const key = `${order.status}|${order.updatedAt.toISOString()}|${order.invoice?.version ?? 0}`;
  return {
    key,
    data: {
      status: order.status,
      updatedAt: order.updatedAt.toISOString(),
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      version: order.invoice?.version ?? 0,
      totalMinor: order.invoice?.totalMinor ?? 0
    }
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");
  const token = url.searchParams.get("token") ?? "";

  let branchId: string | null = null;
  if (scope === "cashier") {
    try {
      const user = await requirePermission(PERMISSIONS.ORDER_READ);
      branchId = user.branchId;
    } catch {
      return fail("يجب تسجيل الدخول", 401);
    }
  } else if (scope === "order") {
    if (token.length < 10 || token.length > 100) return fail("طلب غير صالح", 400);
  } else {
    return fail("نطاق غير معروف", 400);
  }

  const encoder = new TextEncoder();
  let closed = false;
  let lastKey = "";
  let interval: ReturnType<typeof setInterval> | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          cleanup();
        }
      };

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      const tick = async () => {
        try {
          const snapshot =
            scope === "cashier" && branchId
              ? await cashierSnapshot(branchId)
              : await orderSnapshot(token);
          if (!snapshot) {
            send("error", { message: "الطلب غير موجود" });
            cleanup();
            return;
          }
          if (snapshot.key !== lastKey) {
            lastKey = snapshot.key;
            send("update", snapshot.data);
          }
        } catch {
          // نتجاهل أخطاء الشبكة العابرة ونحاول في الدورة التالية
        }
      };

      send("ready", { scope, at: new Date().toISOString() });
      await tick();
      interval = setInterval(tick, 2000);
      heartbeat = setInterval(() => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(`: keep-alive\n\n`));
          } catch {
            cleanup();
          }
        }
      }, 15000);

      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
      if (heartbeat) clearInterval(heartbeat);
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
}
