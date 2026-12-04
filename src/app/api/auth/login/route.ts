import { z } from "zod";
import { verifyCredentials, createSession } from "@/lib/auth";
import { handleError, ok, fail, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(6, "كلمة المرور قصيرة")
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    const user = await verifyCredentials(body.email, body.password);
    if (!user) return fail("البريد الإلكتروني أو كلمة المرور غير صحيحة", 401, "BAD_CREDENTIALS");
    await createSession(user.id, request.headers.get("user-agent") ?? undefined);
    return ok({ redirect: "/cashier", user: { name: user.name, roles: user.roles } });
  } catch (error) {
    return handleError(error);
  }
}
