"use client";
import dynamic from "next/dynamic";
import React, { useEffect } from "react";
import { IconBuilding, IconShip, IconUser, IconUserQuestion } from "@tabler/icons-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/StatusPill";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import data from "../data.json";
import { getAllOpenSanctions } from "@/app/dashboard/client/open-sanctions/action";

const CustomResizableTable = dynamic(() => import("@/components/ui/CustomResizable"), {
  ssr: false,
});

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */

// Entity type drives the avatar icon and colour, so the kind of match
// (person / company / vessel) is readable before the name is.
const ENTITY_STYLES = {
  Individual: { icon: IconUser, avatar: "bg-violet-100 text-violet-700", label: "Individual" },
  Organization: { icon: IconBuilding, avatar: "bg-sky-100 text-sky-700", label: "Organization" },
  Vessel: { icon: IconShip, avatar: "bg-teal-100 text-teal-700", label: "Vessel" },
};
const FALLBACK_ENTITY = {
  icon: IconUserQuestion,
  avatar: "bg-muted text-muted-foreground",
  label: "Unknown",
};

// Topics are the most human-readable risk signal in the record; order matters,
// the most severe flags are listed first.
const TOPIC_STYLES = {
  sanction: { label: "Sanctioned", className: "bg-red-50 text-red-700 border-red-200" },
  wanted: { label: "Wanted", className: "bg-red-50 text-red-700 border-red-200" },
  crime: { label: "Crime", className: "bg-orange-50 text-orange-700 border-orange-200" },
  "mare.shadow": {
    label: "Shadow Fleet",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  debarment: { label: "Debarred", className: "bg-amber-50 text-amber-800 border-amber-200" },
  poi: { label: "Person of Interest", className: "bg-slate-100 text-slate-700 border-slate-200" },
  "role.pep": { label: "PEP", className: "bg-purple-50 text-purple-700 border-purple-200" },
};
const TOPIC_ORDER = Object.keys(TOPIC_STYLES);

// Short, recognisable codes for issuing authorities (avatar group).
const AUTHORITY_CODES = {
  "Office of Foreign Assets Control": "OFAC",
  OFAC: "OFAC",
  "Council of the European Union": "EU",
  "State Secretariat for Economic Affairs": "SECO",
  "National Security and Defense Council": "NSDC",
  INTERPOL: "IP",
  "ГУР МО України": "GUR",
};
const AUTHORITY_COLORS = [
  "bg-blue-100 text-blue-800",
  "bg-emerald-100 text-emerald-800",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-800",
  "bg-cyan-100 text-cyan-800",
];

const regionNames =
  typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const uniq = (arr) => [...new Set((arr || []).filter(Boolean))];

const countryName = (code) => {
  if (!code) return null;
  try {
    return regionNames?.of(code.toUpperCase()) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
};

const authorityCode = (name) =>
  AUTHORITY_CODES[name] ||
  name
    .split(/[\s,‑-]+/)
    .filter((w) => /^[A-ZА-ЯІЇЄ]/.test(w))
    .map((w) => w[0])
    .join("")
    .slice(0, 4) ||
  name.slice(0, 2).toUpperCase();

const formatDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const titleCase = (s) =>
  s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s;

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

// Tooltip body for long lists (aliases can run to 20+ entries): a count header
// and a height-capped, scrollable list, so the tooltip never outgrows the
// viewport. Radix tooltip content stays open while hovered, so it can be scrolled.
function TooltipList({ title, items, renderItem }) {
  return (
    <TooltipContent className="w-72 max-w-xs p-0">
      {title && <p className="border-b border-background/20 px-3 py-1.5 font-semibold">{title}</p>}
      <ul className="max-h-60 space-y-1 overflow-y-auto overscroll-contain px-3 py-2">
        {items.map((item, i) => (
          <li key={i} className="break-words leading-snug">
            {renderItem ? renderItem(item) : item}
          </li>
        ))}
      </ul>
    </TooltipContent>
  );
}

function TagList({ items, max = 2, className, render }) {
  if (!items?.length) return <span className="text-sm text-muted-foreground">-</span>;
  const shown = items.slice(0, max);
  const rest = items.slice(max);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shown.map((item) => (
        <Tooltip key={item}>
          <TooltipTrigger asChild>
            <Badge className={cn("max-w-[160px] truncate border text-[0.65rem]", className)}>
              {render ? render(item) : item}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{item}</TooltipContent>
        </Tooltip>
      ))}
      {rest.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge className="border border-neutral-200 bg-neutral-100 text-[0.65rem] text-neutral-700">
              +{rest.length}
            </Badge>
          </TooltipTrigger>
          <TooltipList title={`${rest.length} more`} items={rest} />
        </Tooltip>
      )}
    </div>
  );
}

function DetailLine({ label, value }) {
  if (!value) return null;
  return (
    <p className="text-xs">
      <span className="text-muted-foreground">{label}: </span>
      <span className="font-mono text-gray-700">{value}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

const columns = [
  {
    id: "entity",
    header: "Entity",
    size: 280,
    cell: ({ row }) => {
      const r = row.original;
      const style = ENTITY_STYLES[r.entity_type] || FALLBACK_ENTITY;
      const Icon = style.icon;
      const aliases = (r.names || []).filter((n) => !n.is_primary).length;
      return (
        <div className="flex items-center gap-3">
          <Avatar className="size-9">
            <AvatarFallback className={style.avatar}>
              <Icon className="size-4" />
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-bold text-gray-700" title={r.primary_name}>
              {titleCase(r.primary_name)}
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-mono">{r._id}</span>
              {aliases > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-default underline decoration-dotted">
                      +{aliases} alias{aliases > 1 ? "es" : ""}
                    </span>
                  </TooltipTrigger>
                  <TooltipList
                    title={`${aliases} alias${aliases > 1 ? "es" : ""}`}
                    items={r.names.filter((n) => !n.is_primary)}
                    renderItem={(n) => (
                      <>
                        {n.name}
                        <span className="opacity-60"> · {n.alias_type}</span>
                      </>
                    )}
                  />
                </Tooltip>
              )}
            </div>
          </div>
        </div>
      );
    },
  },
  {
    id: "type",
    header: "Type",
    size: 140,
    cell: ({ row }) => {
      const r = row.original;
      const style = ENTITY_STYLES[r.entity_type] || FALLBACK_ENTITY;
      return (
        <div className="flex flex-col gap-1">
          <Badge className={cn("border border-transparent text-[0.65rem]", style.avatar)}>
            {style.label}
          </Badge>
          {r.vessel_type && <span className="text-xs text-muted-foreground">{r.vessel_type}</span>}
          {r.entity_type === "Individual" && r.gender && (
            <span className="text-xs capitalize text-muted-foreground">{r.gender}</span>
          )}
        </div>
      );
    },
  },
  {
    id: "risk",
    header: "Risk Flags",
    size: 200,
    cell: ({ row }) => {
      const topics = [...(row.original.topics || [])].sort(
        (a, b) => (TOPIC_ORDER.indexOf(a) + 1 || 99) - (TOPIC_ORDER.indexOf(b) + 1 || 99),
      );
      if (!topics.length) return <span className="text-sm text-muted-foreground">-</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {topics.map((t) => {
            const s = TOPIC_STYLES[t] || {
              label: t,
              className: "bg-neutral-100 text-neutral-700 border-neutral-200",
            };
            return (
              <Badge key={t} className={cn("border text-[0.65rem]", s.className)}>
                {s.label}
              </Badge>
            );
          })}
        </div>
      );
    },
  },
  {
    id: "country",
    header: "Jurisdiction",
    size: 160,
    cell: ({ row }) => {
      const r = row.original;
      const countries = uniq([
        ...(r.countries || []),
        ...(r.nationalities || []),
        ...(r.citizenship || []),
        r.vessel_flag,
      ]);
      if (!countries.length) return <span className="text-sm text-muted-foreground">-</span>;
      return (
        <div className="flex flex-col gap-1">
          {countries.map((c) => (
            <div key={c} className="flex items-center gap-1.5 text-sm text-gray-700">
              <span className="rounded bg-neutral-100 px-1 font-mono text-[0.65rem] font-semibold uppercase text-neutral-600">
                {c}
              </span>
              <span className="truncate">{countryName(c)}</span>
              {c === r.vessel_flag && (
                <span className="text-[0.65rem] text-muted-foreground">(flag)</span>
              )}
            </div>
          ))}
        </div>
      );
    },
  },
  {
    id: "identifiers",
    header: "Key Identifiers",
    size: 200,
    cell: ({ row }) => {
      const r = row.original;
      const lines = [];
      if (r.entity_type === "Vessel") {
        lines.push(["IMO", r.imo_number], ["MMSI", r.mmsi], ["Call sign", r.call_sign]);
      }
      if (r.entity_type === "Individual") {
        lines.push(["DOB", formatDate(r.date_of_birth)], ["Born in", titleCase(r.place_of_birth)]);
      }
      (r.identification_numbers || []).forEach((id) => lines.push([id.type, id.number]));
      const visible = lines.filter(([, v]) => v);
      if (!visible.length) return <span className="text-sm text-muted-foreground">-</span>;
      return (
        <div className="space-y-0.5">
          {visible.map(([label, value]) => (
            <DetailLine key={`${label}-${value}`} label={label} value={value} />
          ))}
        </div>
      );
    },
  },
  {
    id: "programs",
    header: "Sanction Programs",
    size: 220,
    cell: ({ row }) => (
      <TagList
        items={uniq(row.original.sanctions_programs)}
        max={2}
        className="border-red-100 bg-red-50/60 text-red-800"
      />
    ),
  },
  {
    id: "authorities",
    header: "Listed By",
    size: 160,
    cell: ({ row }) => {
      const r = row.original;
      const lists = uniq(r.sanctions_lists);
      if (!lists.length) return <span className="text-sm text-muted-foreground">-</span>;
      const shown = lists.slice(0, 4);
      const rest = lists.length - shown.length;
      return (
        <div className="flex flex-col gap-1">
          <div className="flex -space-x-2">
            {shown.map((name, i) => (
              <Tooltip key={name}>
                <TooltipTrigger asChild>
                  <Avatar className="size-7 ring-2 ring-white">
                    <AvatarFallback
                      className={cn(
                        "text-[0.55rem] font-bold",
                        AUTHORITY_COLORS[i % AUTHORITY_COLORS.length],
                      )}
                    >
                      {authorityCode(name)}
                    </AvatarFallback>
                  </Avatar>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">{name}</TooltipContent>
              </Tooltip>
            ))}
            {rest > 0 && (
              <Avatar className="size-7 ring-2 ring-white">
                <AvatarFallback className="bg-neutral-200 text-[0.6rem] font-bold text-neutral-700">
                  +{rest}
                </AvatarFallback>
              </Avatar>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {r.datasets?.length || 0} dataset{r.datasets?.length === 1 ? "" : "s"} ·{" "}
            {r.referent_count || 0} source{r.referent_count === 1 ? "" : "s"}
          </span>
        </div>
      );
    },
  },
  {
    id: "status",
    header: "Status",
    size: 120,
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div className="flex flex-col gap-1">
          {r.is_delisted ? (
            <StatusPill variant="muted">Delisted</StatusPill>
          ) : (
            <StatusPill variant="danger">Active</StatusPill>
          )}
          {r.is_deceased && <StatusPill variant="dark">Deceased</StatusPill>}
          {r.pep_is_active && <StatusPill variant="warning">Active PEP</StatusPill>}
        </div>
      );
    },
  },
  {
    id: "dates",
    header: "Listed / Updated",
    size: 150,
    cell: ({ row }) => {
      const r = row.original;
      const listed = uniq(r.listing_dates).sort()[0];
      return (
        <div className="space-y-0.5 text-xs">
          <p>
            <span className="text-muted-foreground">Listed: </span>
            <span className="text-gray-700">
              {formatDate(listed) || formatDate(r.first_seen) || "-"}
            </span>
          </p>
          <p>
            <span className="text-muted-foreground">Changed: </span>
            <span className="text-gray-700">{formatDate(r.last_change) || "-"}</span>
          </p>
        </div>
      );
    },
  },
];

export default function OpenSanctionsList() {
  const [openSanctionsData, setOpenSanctionsData] = React.useState(data);

  const fetchOpenSanctionsData = async () => {
    try {
      const data = await getAllOpenSanctions();
      console.log("Fetched open sanctions data:", data);
      setOpenSanctionsData(data);
    } catch (error) {
      console.error("Error fetching open sanctions data:", error);
    }
  };

  useEffect(() => {
    fetchOpenSanctionsData();
  }, []);
  return (
    <div>
      <div className="mb-2">
        <h1 className="text-lg font-bold text-gray-800">Open Sanctions</h1>
        <p className="text-sm text-muted-foreground">
          {data.length} screened {data.length === 1 ? "entity" : "entities"}
        </p>
      </div>
      <CustomResizableTable
        mainClass="open-sanctions-table"
        tableId="open-sanctions-table"
        columns={columns}
        data={data}
      />
    </div>
  );
}
