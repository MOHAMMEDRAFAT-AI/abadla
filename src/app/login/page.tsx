import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { Brand } from "@/components/ui";
import { Flame, ShieldCheck, Zap } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: false }
};

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/cashier");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden bg-ink p-10 text-toum lg:flex lg:flex-col lg:justify-between">
        <div className="grill-lines absolute inset-0 opacity-40" aria-hidden />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-sumac/20 blur-3xl" aria-hidden />
        <div className="relative">
          <Brand />
        </div>

        <div className="relative max-w-md">
          <p className="inline-flex items-center gap-2 rounded-full border border-saffron/30 bg-saffron/10 px-3 py-1 text-[11px] font-semibold text-saffron">
            <Flame className="h-3.5 w-3.5" /> لوحة الكاشير
          </p>
          <h1 className="mt-5 text-5xl leading-[1.15]">
            من الطاولة
            <br />
            إلى <span className="text-saffron">الفاتورة</span>،
            <br />
            بخطوة واحدة.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-toum/50">
            استقبل الطلبات لحظياً، عدّل الفاتورة قبل اعتمادها، اطبع الإيصال، وسجّل التسليم —
            والطلب الأصلي محفوظ دائماً.
          </p>
          <ul className="mt-8 space-y-3 text-xs text-toum/55">
            <li className="flex items-center gap-2.5">
              <Zap className="h-4 w-4 text-saffron" /> تحديث لحظي لكل طلب جديد
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-saffron" /> احتساب مالي على الخادم وقفل الفاتورة بعد الاعتماد
            </li>
            <li className="flex items-center gap-2.5">
              <Flame className="h-4 w-4 text-saffron" /> إيصال حراري 80mm جاهز للطباعة
            </li>
          </ul>
        </div>

        <p className="relative text-[10px] text-toum/25">
          شاورما العبادلة — نظام الطلبات والخدمة الذاتية · الإصدار الأول
        </p>
      </section>

      <section className="flex items-center justify-center bg-toum px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Brand tone="dark" />
          </div>
          <div className="mb-7">
            <p className="text-[11px] font-semibold text-sumac">أهلاً بعودتك</p>
            <h2 className="mt-1 text-3xl">تسجيل الدخول</h2>
            <p className="mt-1.5 text-xs text-ink/45">
              ادخل بحساب الكاشير أو مدير النظام للمتابعة.
            </p>
          </div>
          <LoginForm />
          <p className="mt-6 text-center text-[10px] text-ink/30">
            الدخول مخصص لموظفي المطعم. الزبائن لا يحتاجون حساباً.
          </p>
        </div>
      </section>
    </div>
  );
}
