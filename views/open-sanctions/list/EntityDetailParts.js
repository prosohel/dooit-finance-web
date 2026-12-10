"use client";

/**
 * Presentation primitives for the entity detail sheet. They only lay out
 * values; they never drop or rewrite them (apart from hiding empty fields).
 */

import React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { uniq } from "./utils";

export const isEmpty = (v) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** "issuing_country" -> "Issuing country" */
export const humanizeKey = (k) => {
  const s = String(k).replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function Section({ title, count, description, action, children, className }) {
  return (
    <section className={cn("space-y-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          {title}
          {count != null && (
            <span className="rounded-full bg-neutral-100 px-1.5 py-px text-[11px] font-medium tabular-nums text-neutral-600">
              {count}
            </span>
          )}
        </h3>
        {action}
      </div>
      {description && <p className="-mt-1 text-xs text-muted-foreground">{description}</p>}
      {children}
    </section>
  );
}

/** Quiet surface used for every grouped block, so all panels share one look. */
export function Panel({ className, children }) {
  return <div className={cn("rounded-lg border border-neutral-200 bg-white", className)}>{children}</div>;
}

export function EmptyNote({ children = "None recorded" }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/**
 * Key/value list. `fields` is [label, value, { mono }?][]; empty values are
 * skipped, and an all-empty list shows a single empty note.
 */
export function KeyValueList({ fields, empty = "None recorded", labelWidth = "w-36" }) {
  const rows = fields.filter(([, value]) => !isEmpty(value));
  if (!rows.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <Panel>
      <dl className="divide-y divide-neutral-100">
        {rows.map(([label, value, opts]) => (
          <div key={label} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:gap-4">
            <dt className={cn("shrink-0 text-xs leading-5 text-muted-foreground", labelWidth)}>
              {label}
            </dt>
            <dd
              className={cn(
                "min-w-0 flex-1 break-words text-sm leading-5 text-gray-900",
                opts?.mono && "font-mono text-[13px]",
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

const TONES = {
  neutral: "border-neutral-200 bg-neutral-50 text-neutral-700",
  danger: "border-red-100 bg-red-50 text-red-800",
  warning: "border-amber-100 bg-amber-50 text-amber-800",
};

export function Tags({ items, tone = "neutral", toneFor }) {
  const list = uniq(items);
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((item) => (
        <Badge
          key={item}
          className={cn("border text-xs font-medium", TONES[toneFor?.(item) || tone])}
        >
          {item}
        </Badge>
      ))}
    </div>
  );
}

/** Flat scalar entries of an object of unknown shape (nested values are left out, as before). */
const scalarEntries = (value) =>
  Object.entries(value).filter(
    ([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length) && typeof v !== "object",
  );

/** One record of unknown shape (address, role, relationship…) as a compact key/value grid. */
export function RecordFields({ value }) {
  if (value == null) return null;
  if (typeof value !== "object") return <p className="text-sm text-gray-900">{String(value)}</p>;
  const entries = scalarEntries(value);
  if (!entries.length) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
      {entries.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] leading-4 text-muted-foreground">{humanizeKey(k)}</dt>
          <dd className="break-words text-sm leading-5 text-gray-900">{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A list of unknown-shape records, one row each inside a single panel. */
export function RecordList({ items, empty = "None recorded" }) {
  const rows = (items || []).filter(
    (item) => item != null && (typeof item !== "object" || scalarEntries(item).length),
  );
  if (!rows.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <Panel>
      <ul className="divide-y divide-neutral-100">
        {rows.map((item, i) => (
          <li key={i} className="px-3 py-2.5">
            <RecordFields value={item} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Small labelled fact used in the header summary strip. */
export function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm font-medium text-gray-900">{children}</p>
    </div>
  );
}
