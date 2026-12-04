import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export class AppError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error: message, code }, { status });
}

export function handleError(error: unknown) {
  if (error instanceof AppError) return fail(error.message, error.status, error.code);
  if (error instanceof AuthError) return fail(error.message, error.status);
  if (error instanceof ZodError) {
    const first = error.issues[0];
    return fail(first?.message ?? "بيانات غير صالحة", 422, "VALIDATION");
  }
  console.error("[api]", error);
  return fail("حدث خطأ غير متوقع، حاول مرة أخرى", 500, "INTERNAL");
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new AppError("صيغة الطلب غير صحيحة", 400, "BAD_JSON");
  }
}
