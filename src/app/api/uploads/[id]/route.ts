import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * يقدّم صورة صنف مخزّنة في قاعدة البيانات.
 * المعرّف ثابت، لذا نسمح للتخزين المؤقت (CDN) بالاحتفاظ بالصورة طويلاً.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!id) return new Response("Not found", { status: 404 });

  const image = await db.uploadedImage.findUnique({
    where: { id },
    select: { data: true, mimeType: true, size: true }
  });
  if (!image) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Length": String(image.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
