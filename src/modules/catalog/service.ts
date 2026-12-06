import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http";
import { DEFAULT_ITEM_IMAGE } from "@/lib/constants";
import type { CategoryView } from "./types";

export type { CategoryView, MenuItemView, OptionGroupView, OptionView } from "./types";

export async function getMenu(branchId: string): Promise<CategoryView[]> {
  const categories = await db.category.findMany({
    where: { branchId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      menuItems: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          optionGroups: {
            orderBy: { sortOrder: "asc" },
            include: { options: { orderBy: { sortOrder: "asc" } } }
          }
        }
      }
    }
  });

  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    description: category.description,
    imageUrl: category.imageUrl,
    sortOrder: category.sortOrder,
    items: category.menuItems.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      imageUrl: item.imageUrl,
      basePriceMinor: item.basePriceMinor,
      isAvailable: item.isAvailable,
      categoryId: item.categoryId,
      sortOrder: item.sortOrder,
      optionGroups: item.optionGroups.map((group) => ({
        id: group.id,
        name: group.name,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        isRequired: group.isRequired,
        options: group.options.map((option) => ({
          id: option.id,
          name: option.name,
          priceDeltaMinor: option.priceDeltaMinor,
          isAvailable: option.isAvailable
        }))
      }))
    }))
  })).filter((category) => category.items.length > 0);
}

export async function getTables(branchId: string) {
  const [tables, activeOrders] = await Promise.all([
    db.diningTable.findMany({
      where: { branchId, isActive: true },
      orderBy: { number: "asc" }
    }),
    db.order.findMany({
      where: {
        branchId,
        channel: "DINE_IN",
        status: { not: "PAID" },
        tableId: { not: null }
      },
      select: { tableId: true }
    })
  ]);
  const occupiedIds = new Set(
    activeOrders.map((o) => o.tableId).filter((id): id is string => Boolean(id))
  );
  return tables.map((table) => ({
    id: table.id,
    number: table.number,
    label: table.label,
    isOccupied: occupiedIds.has(table.id)
  }));
}

export async function getCatalogForCashier(branchId: string) {
  const categories = await db.category.findMany({
    where: { branchId, isActive: true },
    orderBy: { sortOrder: "asc" },
    include: {
      // يشمل الأصناف المخفية حتى يستطيع المدير أو الكاشير إظهارها مرة أخرى.
      menuItems: {
        orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }],
        include: {
          optionGroups: {
            orderBy: { sortOrder: "asc" },
            include: { options: { orderBy: { sortOrder: "asc" } } }
          }
        }
      }
    }
  });
  return categories;
}

export async function setItemAvailability(branchId: string, itemId: string, isAvailable: boolean) {
  const item = await db.menuItem.findFirst({ where: { id: itemId, branchId } });
  if (!item) throw new AppError("الصنف غير موجود", 404, "NOT_FOUND");
  return db.menuItem.update({ where: { id: itemId }, data: { isAvailable } });
}

export async function setItemVisibility(branchId: string, itemId: string, isActive: boolean) {
  const item = await db.menuItem.findFirst({ where: { id: itemId, branchId } });
  if (!item) throw new AppError("الصنف غير موجود", 404, "NOT_FOUND");
  return db.menuItem.update({ where: { id: itemId }, data: { isActive } });
}

function normalizeImageUrl(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const url = value.trim();
  if (!url) return null;
  if (url.length > 500) {
    throw new AppError("رابط الصورة طويل جداً", 422, "BAD_IMAGE");
  }
  if (!url.startsWith("/") && !/^https?:\/\//i.test(url)) {
    throw new AppError("رابط الصورة غير صالح", 422, "BAD_IMAGE");
  }
  return url;
}

export async function updateItemPrice(branchId: string, itemId: string, priceMinor: number) {
  const item = await db.menuItem.findFirst({ where: { id: itemId, branchId } });
  if (!item) throw new AppError("الصنف غير موجود", 404, "NOT_FOUND");
  if (!Number.isInteger(priceMinor) || priceMinor < 0) {
    throw new AppError("سعر غير صالح", 422, "BAD_PRICE");
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.menuItem.update({
      where: { id: itemId },
      data: { basePriceMinor: priceMinor }
    });
    await tx.menuItemPrice.create({
      data: {
        menuItemId: itemId,
        priceMinor,
        reason: `تعديل يدوي من ${item.basePriceMinor} إلى ${priceMinor}`
      }
    });
    return updated;
  });
}

export async function updateMenuItem(
  branchId: string,
  itemId: string,
  data: {
    name?: string;
    description?: string | null;
    priceMinor?: number;
    imageUrl?: string | null;
    categoryId?: string;
    isAvailable?: boolean;
    isActive?: boolean;
  }
) {
  const item = await db.menuItem.findFirst({ where: { id: itemId, branchId } });
  if (!item) throw new AppError("الصنف غير موجود", 404, "NOT_FOUND");

  const name = data.name?.trim();
  if (name !== undefined && name.length < 2) {
    throw new AppError("اسم الصنف قصير جداً", 422, "BAD_NAME");
  }
  if (data.priceMinor !== undefined) {
    if (!Number.isInteger(data.priceMinor) || data.priceMinor < 0) {
      throw new AppError("سعر غير صالح", 422, "BAD_PRICE");
    }
  }

  if (data.categoryId !== undefined) {
    const category = await db.category.findFirst({
      where: { id: data.categoryId, branchId, isActive: true }
    });
    if (!category) throw new AppError("القسم غير موجود", 404, "NOT_FOUND");
  }

  const imageUrl = normalizeImageUrl(data.imageUrl);

  return db.$transaction(async (tx) => {
    const updated = await tx.menuItem.update({
      where: { id: itemId },
      data: {
        ...(name ? { name } : {}),
        ...(data.description !== undefined
          ? { description: data.description?.trim().slice(0, 300) || null }
          : {}),
        ...(data.priceMinor !== undefined ? { basePriceMinor: data.priceMinor } : {}),
        ...(imageUrl !== undefined ? { imageUrl } : {}),
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
        ...(data.isAvailable !== undefined ? { isAvailable: data.isAvailable } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {})
      }
    });

    if (data.priceMinor !== undefined && data.priceMinor !== item.basePriceMinor) {
      await tx.menuItemPrice.create({
        data: {
          menuItemId: itemId,
          priceMinor: data.priceMinor,
          reason: `تعديل السعر من ${item.basePriceMinor} إلى ${data.priceMinor}`
        }
      });
    }

    return updated;
  });
}

export async function createCategory(
  branchId: string,
  input: { name: string; description?: string | null }
) {
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("اسم القسم قصير جداً", 422, "BAD_NAME");
  const existing = await db.category.findFirst({ where: { branchId, name } });
  if (existing) throw new AppError("يوجد قسم بهذا الاسم", 409, "DUPLICATE");

  const max = await db.category.aggregate({
    where: { branchId },
    _max: { sortOrder: true }
  });

  return db.category.create({
    data: {
      branchId,
      name,
      description: input.description?.trim().slice(0, 300) || null,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
      imageUrl: DEFAULT_ITEM_IMAGE
    }
  });
}

export async function createMenuItem(
  branchId: string,
  input: {
    categoryId: string;
    name: string;
    description?: string | null;
    priceMinor: number;
    imageUrl?: string | null;
    isAvailable?: boolean;
    isActive?: boolean;
  }
) {
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("اسم الصنف قصير جداً", 422, "BAD_NAME");
  if (!Number.isInteger(input.priceMinor) || input.priceMinor < 0) {
    throw new AppError("سعر غير صالح", 422, "BAD_PRICE");
  }

  const imageUrl = normalizeImageUrl(input.imageUrl) ?? DEFAULT_ITEM_IMAGE;

  const category = await db.category.findFirst({
    where: { id: input.categoryId, branchId, isActive: true }
  });
  if (!category) throw new AppError("القسم غير موجود", 404, "NOT_FOUND");

  const max = await db.menuItem.aggregate({
    where: { categoryId: category.id },
    _max: { sortOrder: true }
  });

  return db.$transaction(async (tx) => {
    const item = await tx.menuItem.create({
      data: {
        branchId,
        categoryId: category.id,
        name,
        description: input.description?.trim().slice(0, 300) || null,
        imageUrl,
        basePriceMinor: input.priceMinor,
        isAvailable: input.isAvailable ?? true,
        isActive: input.isActive ?? true,
        sortOrder: (max._max.sortOrder ?? 0) + 1
      }
    });
    await tx.menuItemPrice.create({
      data: { menuItemId: item.id, priceMinor: input.priceMinor, reason: "سعر الإنشاء" }
    });
    return item;
  });
}
