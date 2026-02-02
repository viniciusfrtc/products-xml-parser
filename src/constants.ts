export const ONE_MB = 1_048_576;
export const FIVE_MB = 5 * ONE_MB;
export const EMPTY_ARRAY_SIZE = 2;
export const COMMA_SIZE = 1;
export const ITEM_TAG = "item";

export const TAG_TO_PROPERTY: Record<string, "id" | "title" | "description"> = {
  id: "id",
  "g:id": "id",
  title: "title",
  "g:title": "title",
  description: "description",
  "g:description": "description",
};

export const MAX_LENGTH = {
  id: 50,
  title: 150,
  description: 5000,
} as const;
