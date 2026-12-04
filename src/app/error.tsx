"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Brand } from "@/components/ui";

export default function ErrorBoundary({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-dvh place-items-center bg-toum px-5">
      <div className="w-full max-w-sm text-center">
        <div className="mb-8 flex justify-center">
          <Brand tone="dark" />
        </div>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-sumac/10 text-sumac">
          <TriangleAlert className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-3xl">حدث خطأ غير متوقع</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink/45">
          لم تكتمل العملية. بياناتك لم تُفقد — أعد المحاولة، وإذا تكرّر الخطأ تواصل مع مدير
          النظام.
        </p>
        <button type="button" onClick={reset} className="btn-saffron mt-6 w-full">
          <RotateCcw className="h-4 w-4" /> إعادة المحاولة
        </button>
        <a href="/" className="btn-ghost mt-2 w-full">
          العودة للرئيسية
        </a>
      </div>
    </div>
  );
}
