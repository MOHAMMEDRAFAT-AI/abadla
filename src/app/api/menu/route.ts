import { getDefaultBranch } from "@/lib/branch";
import { getMenu } from "@/modules/catalog/service";
import { handleError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const branch = await getDefaultBranch();
    const categories = await getMenu(branch.id);
    return ok({
      categories,
      branch: {
        id: branch.id,
        name: branch.name,
        address: branch.address,
        phone: branch.phone,
        currency: branch.currency
      }
    });
  } catch (error) {
    return handleError(error);
  }
}
