import { Brand } from "@/components/ui";
import { ArrowRight, SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-toum px-5">
      <div className="w-full max-w-sm text-center">
        <div className="mb-8 flex justify-center">
          <Brand tone="dark" />
        </div>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-ink text-saffron">
          <SearchX className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-3xl">الصفحة غير موجودة</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink/45">
          ربما انتهت صلاحية رابط الطلب أو أن العنوان غير صحيح. يمكنك العودة للقائمة والطلب من
          جديد.
        </p>
        <a href="/" className="btn-saffron mt-6 w-full">
          العودة إلى القائمة <ArrowRight className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
