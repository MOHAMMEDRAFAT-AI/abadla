import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { AppError, handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif"
};

export async function POST(request: Request) {
  try {
    await requirePermission(PERMISSIONS.CATALOG_MANAGE);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new AppError("لم يتم اختيار صورة", 422, "BAD_FILE");
    }
    if (file.size === 0) {
      throw new AppError("الملف فارغ", 422, "BAD_FILE");
    }
    if (file.size > MAX_BYTES) {
      throw new AppError("حجم الصورة يجب أن يكون أقل من 4 ميغابايت", 422, "FILE_TOO_LARGE");
    }

    const extension = EXTENSIONS[file.type];
    if (!extension) {
      throw new AppError("صيغة الصورة غير مدعومة (JPG أو PNG أو WEBP أو GIF)", 422, "BAD_TYPE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const image = await db.uploadedImage.create({
      data: {
        filename: (file.name || `image.${extension}`).slice(0, 200),
        mimeType: file.type,
        size: buffer.byteLength,
        data: buffer
      },
      select: { id: true }
    });

    return ok({ url: `/api/uploads/${image.id}` }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
