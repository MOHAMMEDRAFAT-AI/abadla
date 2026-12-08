import type { CashierOrderDetail, EditableLine } from "./types";

/** يحوّل بنود الفاتورة القابلة للتعديل إلى سطور واجهة موحّدة للكاشير ونقطة البيع. */
export function toEditableLines(detail: CashierOrderDetail): EditableLine[] {
  const items = detail.invoice?.items ?? [];
  return items
    .filter((item) => item.menuItemId)
    .map((item) => ({
      key: item.id,
      menuItemId: item.menuItemId as string,
      name: item.name,
      imageUrl: null,
      unitPriceMinor: item.unitPriceMinor,
      quantity: item.quantity,
      note: item.note ?? "",
      source:
        item.source === "CASHIER_ADDED"
          ? "CASHIER_ADDED"
          : item.source === "CUSTOMER_ADDED"
            ? "CUSTOMER_ADDED"
            : "CUSTOMER",
      options: item.options.map((option) => ({
        id: option.id,
        optionId: option.optionId,
        name: option.name,
        groupName: option.groupName,
        priceDeltaMinor: option.priceDeltaMinor
      }))
    }));
}

export function editableSignature(lines: EditableLine[], note: string, discountMinor = 0): string {
  return JSON.stringify({
    note,
    discountMinor,
    items: lines.map((line) => ({
      menuItemId: line.menuItemId,
      quantity: line.quantity,
      note: line.note,
      options: line.options.map((option) => option.optionId).sort()
    }))
  });
}
