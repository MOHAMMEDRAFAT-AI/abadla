import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * فحص سريع للإنتاج: هل قاعدة البيانات متصلة ومهيأة؟
 * افتح /api/health بعد النشر للتأكد من Supabase والمهاجرات والبيانات.
 */
export async function GET() {
  const startedAt = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const [branches, items] = await Promise.all([
      db.branch.count({ where: { isActive: true } }),
      db.menuItem.count()
    ]);

    return NextResponse.json({
      ok: true,
      database: "connected",
      branches,
      menuItems: items,
      latencyMs: Date.now() - startedAt,
      hint:
        branches === 0
          ? "قاعدة البيانات متصلة لكنها فارغة. شغّل npm run db:deploy ثم npm run db:seed"
          : undefined
    });
  } catch (error) {
    console.error("[health] database check failed", error);
    return NextResponse.json(
      {
        ok: false,
        database: "unreachable",
        latencyMs: Date.now() - startedAt,
        hint:
          "تأكد من DATABASE_URL و DIRECT_URL في Vercel، ثم نفّذ npm run db:deploy و npm run db:seed"
      },
      { status: 503 }
    );
  }
}
