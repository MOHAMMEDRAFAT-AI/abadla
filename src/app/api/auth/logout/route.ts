import { destroySession } from "@/lib/auth";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await destroySession();
    return ok({ redirect: "/login" });
  } catch (error) {
    return handleError(error);
  }
}
