-- صور الأصناف المرفوعة من لوحة الكاشير.
-- Vercel لا يسمح بالكتابة الدائمة في نظام الملفات، لذلك نخزّن الصورة في قاعدة البيانات.
CREATE TABLE "UploadedImage" (
  "id" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UploadedImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UploadedImage_createdAt_idx" ON "UploadedImage"("createdAt");
