// Shared helpers for the sanctions data explorer.

/** Normalises a field that may be an array, a single value or empty into an array. */
export const toList = (value) => {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === "") return [];
  return [value];
};

export const uniq = (arr) => [...new Set(toList(arr).filter(Boolean))];

/** Accepts ISO strings, "YYYY-MM-DD HH:mm:ss" and Mongo { $date } values. */
export const formatDate = (value) => {
  if (!value) return null;
  const raw = typeof value === "object" && value.$date ? value.$date : value;
  const str = typeof raw === "string" ? raw.replace(/^(\d{4}-\d{2}-\d{2}) (\d)/, "$1T$2") : raw;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

/** Turns ALL-CAPS source names into Title Case; leaves mixed case alone. */
export const titleCase = (s) =>
  s && typeof s === "string" && s === s.toUpperCase()
    ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : s;

const regionNames =
  typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

/** Sources mix ISO codes ("ru") and full names ("Russia"); expand codes only. */
export const countryName = (value) => {
  if (!value) return null;
  if (!/^[a-z]{2}$/i.test(value)) return value;
  try {
    return regionNames?.of(value.toUpperCase()) || value.toUpperCase();
  } catch {
    return value.toUpperCase();
  }
};

export const numberFormat = new Intl.NumberFormat("en");
