import "server-only";
import { db } from "@/lib/db";

export async function getDefaultBranch() {
  const branch = await db.branch.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" }
  });
  if (!branch) throw new Error("لم يتم تهيئة الفرع. شغّل npm run db:seed");
  return branch;
}
