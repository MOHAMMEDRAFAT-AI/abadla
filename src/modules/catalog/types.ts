export type OptionView = {
  id: string;
  name: string;
  priceDeltaMinor: number;
  isAvailable: boolean;
};

export type OptionGroupView = {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  options: OptionView[];
};

export type MenuItemView = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  basePriceMinor: number;
  isAvailable: boolean;
  categoryId: string;
  sortOrder: number;
  optionGroups: OptionGroupView[];
};

export type CategoryView = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  items: MenuItemView[];
};

export type TableView = {
  id: string;
  number: number;
  label: string | null;
  isOccupied: boolean;
};

export type CartLine = {
  key: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  unitPriceMinor: number;
  quantity: number;
  note: string;
  options: { id: string; name: string; groupName: string; priceDeltaMinor: number }[];
};
