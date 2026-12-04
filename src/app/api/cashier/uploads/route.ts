import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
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

    const directory = path.join(process.cwd(), "public", "uploads");
    await mkdir(directory, { recursive: true });

    const filename = `${Date.now()}-${randomUUID()}.${extension}`;
    await writeFile(path.join(directory, filename), Buffer.from(await file.arrayBuffer()));

    return ok({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
