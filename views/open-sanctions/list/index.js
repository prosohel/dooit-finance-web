"use client";
import dynamic from "next/dynamic";
import React from "react";
import {
  IconAlertTriangle,
  IconBuilding,
  IconChevronLeft,
  IconChevronRight,
  IconPlane,
  IconShip,
  IconUser,
  IconUserQuestion,
} from "@tabler/icons-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/StatusPill";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  getAllOpenSanctions,
  getOpenSanctionFacets,
  getOpenSanctionSummary,
  streamOpenSanctions,
} from "@/app/dashboard/client/open-sanctions/action";
import FilterToolbar, { CATEGORY_LABELS, DEFAULT_FILTERS } from "./FilterToolbar";
import EntityDetailSheet from "./EntityDetailSheet";
import RefreshOpenSanctionsDialog from "./RefreshOpenSanctionsDialog";
import { countryName, formatDate, numberFormat, titleCase, toList, uniq } from "./utils";

const CustomResizableTable = dynamic(() => import("@/components/ui/CustomResizable"), {
  ssr: false,
});

const PAGE_SIZES = [25, 50, 100, 200];
const DEFAULT_SORT = "name_asc";
const DEFAULT_MAX_OFFSET = 50000;

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */

// Entity type drives the avatar icon and colour, so the kind of match
// (person / company / vessel) is readable before the name is.
const ENTITY_STYLES = {
  Individual: { icon: IconUser, avatar: "bg-violet-100 text-violet-700", label: "Individual" },
  Organization: { icon: IconBuilding, avatar: "bg-sky-100 text-sky-700", label: "Organization" },
  Vessel: { icon: IconShip, avatar: "bg-teal-100 text-teal-700", label: "Vessel" },
  Aircraft: { icon: IconPlane, avatar: "bg-amber-100 text-amber-800", label: "Aircraft" },
};
const FALLBACK_ENTITY = {
  icon: IconUserQuestion,
  avatar: "bg-muted text-muted-foreground",
  label: "Unknown",
};

// Category codes (`types`) and OpenSanctions topics, most severe first.
const FLAG_STYLES = {
  SAN: { label: "Sanctioned", className: "bg-red-50 text-red-700 border-red-200" },
  sanction: { label: "Sanctioned", className: "bg-red-50 text-red-700 border-red-200" },
  wanted: { label: "Wanted", className: "bg-red-50 text-red-700 border-red-200" },
  CRIME: { label: "Crime", className: "bg-orange-50 text-orange-700 border-orange-200" },
  crime: { label: "Crime", className: "bg-orange-50 text-orange-700 border-orange-200" },
  LE: { label: "Law Enforcement", className: "bg-orange-50 text-orange-700 border-orange-200" },
  AM: { label: "Adverse Media", className: "bg-amber-50 text-amber-800 border-amber-200" },
  "mare.shadow": {
    label: "Shadow Fleet",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  debarment: { label: "Debarred", className: "bg-amber-50 text-amber-800 border-amber-200" },
  REG: { label: "Regulatory", className: "bg-amber-50 text-amber-800 border-amber-200" },
  SIC: { label: "Special Interest", className: "bg-slate-100 text-slate-700 border-slate-200" },
  poi: { label: "Person of Interest", className: "bg-slate-100 text-slate-700 border-slate-200" },
  PEP: { label: "PEP", className: "bg-purple-50 text-purple-700 border-purple-200" },
  "role.pep": { label: "PEP", className: "bg-purple-50 text-purple-700 border-purple-200" },
};
const FLAG_ORDER = Object.keys(FLAG_STYLES);

// Short, recognisable codes for issuing authorities (avatar group).
const AUTHORITY_CODES = {
  "Office of Foreign Assets Control": "OFAC",
  OFAC: "OFAC",
  "SDN List": "SDN",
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

const authorityCode = (name) =>
  AUTHORITY_CODES[name] ||
  name
    .split(/[\s,‑-]+/)
    .filter((w) => /^[A-ZА-ЯІЇЄ]/.test(w))
    .map((w) => w[0])
    .join("")
    .slice(0, 4) ||
  name.slice(0, 2).toUpperCase();

/* ------------------------------------------------------------------ */
/* Request params                                                      */
/* ------------------------------------------------------------------ */

const buildParams = (filters, sort, page, pageSize) => {
  const birthYear = Number(filters.birth_year);
  return {
    ...filters,
    q: filters.q.trim(),
    imo_number: filters.imo_number.trim(),
    // Out-of-range years are dropped rather than sent and rejected.
    birth_year:
      Number.isInteger(birthYear) && birthYear >= 1800 && birthYear <= 2100 ? birthYear : "",
    // Date input gives YYYY-MM-DD; the API expects an ISO-8601 timestamp.
    updated_after: filters.updated_after ? `${filters.updated_after}T00:00:00Z` : "",
    search_mode: filters.q.trim() ? filters.search_mode : "",
    sort,
    page,
    page_size: pageSize,
  };
};

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

// Tooltip body for long lists: a count header and a height-capped, scrollable list.
function TooltipList({ title, items }) {
  return (
    <TooltipContent className="w-72 max-w-xs p-0">
      {title && <p className="border-b border-background/20 px-3 py-1.5 font-semibold">{title}</p>}
      <ul className="max-h-60 space-y-1 overflow-y-auto overscroll-contain px-3 py-2">
        {items.map((item, i) => (
          <li key={i} className="break-words leading-snug">
            {item}
          </li>
        ))}
      </ul>
    </TooltipContent>
  );
}

function TagList({ items, max = 2, className }) {
  if (!items?.length) return <span className="text-sm text-muted-foreground">-</span>;
  const shown = items.slice(0, max);
  const rest = items.slice(max);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shown.map((item) => (
        <Tooltip key={item}>
          <TooltipTrigger asChild>
            <Badge className={cn("max-w-[160px] truncate border text-[0.65rem]", className)}>
              {item}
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

// Name button that shows the full text in a tooltip only when it is cut off by
// the column width (checked on open, so it stays correct after a column resize).
function TruncatedNameButton({ label, onClick, className }) {
  const ref = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const isTruncated = () => {
    const el = ref.current;
    return !!el && el.scrollWidth > el.clientWidth;
  };
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && isTruncated())}>
      <TooltipTrigger asChild>
        <button
          ref={ref}
          type="button"
          onClick={onClick}
          className={cn("block truncate text-left", className)}
        >
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">{label}</TooltipContent>
    </Tooltip>
  );
}

const Empty = () => <span className="text-sm text-muted-foreground">-</span>;

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

const buildColumns = (onOpen) => [
  {
    id: "entity",
    header: "Entity",
    size: 200,
    cell: ({ row }) => {
      const r = row.original;
      const style = ENTITY_STYLES[r.entity_type] || FALLBACK_ENTITY;
      const Icon = style.icon;
      const aliases = uniq(r.alias_preview).filter((n) => n !== r.name);
      return (
        <div className="flex items-center gap-3">
          <Avatar className="size-9">
            <AvatarFallback className={style.avatar}>
              <Icon className="size-4" />
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <TruncatedNameButton
              label={titleCase(r.name) || r.record_id}
              onClick={() => onOpen(r)}
              className="max-w-[160px] font-bold text-gray-700 hover:text-primary hover:underline"
            />
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span className="font-mono">{r.record_id}</span>
              {aliases.length > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-default underline decoration-dotted">
                      +{aliases.length} alias{aliases.length > 1 ? "es" : ""}
                    </span>
                  </TooltipTrigger>
                  <TooltipList title="Aliases (preview)" items={aliases} />
                </Tooltip>
              )}
            </div>
            {r.source_label && (
              <span className="text-[0.65rem] text-muted-foreground">{r.source_label}</span>
            )}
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
            {r.entity_type || style.label}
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
      const r = row.original;
      const flags = uniq([...toList(r.types), ...toList(r.topics)]);
      // A category and its matching topic (SAN / sanction) render the same badge once.
      const seen = new Set();
      const items = flags
        .sort((a, b) => (FLAG_ORDER.indexOf(a) + 1 || 99) - (FLAG_ORDER.indexOf(b) + 1 || 99))
        .map((f) => ({
          key: f,
          ...(FLAG_STYLES[f] || {
            label: CATEGORY_LABELS[f] || f,
            className: "bg-neutral-100 text-neutral-700 border-neutral-200",
          }),
        }))
        .filter((f) => (seen.has(f.label) ? false : seen.add(f.label)));
      if (!items.length) return <Empty />;
      return (
        <div className="flex flex-wrap gap-1">
          {items.map((f) => (
            <Badge key={f.key} className={cn("border text-[0.65rem]", f.className)}>
              {f.label}
            </Badge>
          ))}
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
      const countries = uniq(
        [
          ...toList(r.country_location),
          ...toList(r.citizenship),
          ...toList(r.countries),
          ...toList(r.nationalities),
        ].map(countryName),
      );
      const flag = countryName(r.vessel_flag);
      if (!countries.length && !flag) return <Empty />;
      return (
        <div className="flex flex-col gap-1 text-sm text-gray-700">
          {countries.map((c) => (
            <span key={c} className="truncate">
              {c}
            </span>
          ))}
          {flag && (
            <span className="truncate">
              {flag} <span className="text-[0.65rem] text-muted-foreground">(flag)</span>
            </span>
          )}
        </div>
      );
    },
  },
  {
    id: "identifiers",
    header: "Key Details",
    size: 200,
    cell: ({ row }) => {
      const r = row.original;
      const lines = [
        ["IMO", r.imo_number],
        ["DOB", formatDate(r.date_of_birth) || r.date_of_birth],
        ["Born", !r.date_of_birth && toList(r.birth_years).join(", ")],
        ["Born in", titleCase(r.place_of_birth)],
        ["PEP role", r.pep_role],
      ].filter(([, v]) => v);
      if (!lines.length) return <Empty />;
      return (
        <div className="space-y-0.5">
          {lines.map(([label, value]) => (
            <DetailLine key={label} label={label} value={value} />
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
      if (!lists.length) return <Empty />;
      const shown = lists.slice(0, 4);
      const rest = lists.length - shown.length;
      const datasets = toList(r.datasets).length;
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
            {lists.length} list{lists.length === 1 ? "" : "s"}
            {datasets > 0 && ` · ${datasets} dataset${datasets === 1 ? "" : "s"}`}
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
    header: "Seen / Updated",
    size: 160,
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div className="space-y-0.5 text-xs">
          <p>
            <span className="text-muted-foreground">First seen: </span>
            <span className="text-gray-700">{formatDate(r.first_seen) || "-"}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Updated: </span>
            <span className="text-gray-700">
              {formatDate(r.last_updated) || formatDate(r.updated_at) || "-"}
            </span>
          </p>
        </div>
      );
    },
  },
];

/* ------------------------------------------------------------------ */
/* Header and pager                                                    */
/* ------------------------------------------------------------------ */

function SourceSummary({ summary, selected, onToggle }) {
  if (!summary?.sources?.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {summary.sources.map((s) => {
        const active = selected.includes(s.source);
        return (
          <button
            key={s.source}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(s.source)}
            className={cn(
              "min-w-36 rounded-md border bg-white px-3 py-2 text-left transition-colors hover:border-primary/50",
              active && "border-primary bg-primary/5",
            )}
          >
            <p className="text-xs text-muted-foreground">{s.label || s.source}</p>
            <p className="text-base font-semibold tabular-nums text-gray-800">
              {s.error ? (
                <span className="text-xs font-normal text-muted-foreground">Count unavailable</span>
              ) : (
                numberFormat.format(s.total_records || 0)
              )}
            </p>
            {!s.error && s.delisted_records > 0 && (
              <p className="text-[0.65rem] text-muted-foreground">
                {numberFormat.format(s.delisted_records)} delisted
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}

function PageJump({ page, max, onJump }) {
  const [draft, setDraft] = React.useState(String(page));
  React.useEffect(() => setDraft(String(page)), [page]);
  const commit = () => {
    const n = Math.min(Math.max(parseInt(draft, 10) || 1, 1), max);
    setDraft(String(n));
    if (n !== page) onJump(n);
  };
  return (
    <Input
      aria-label="Page number"
      inputMode="numeric"
      value={draft}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className="h-8 w-16 bg-white text-center text-sm"
    />
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const EMPTY_RESULT = {
  rows: [],
  pagination: null,
  partialSources: [],
  queryTimeMs: null,
  nextCursor: null,
  hasNext: false,
};

export default function OpenSanctionsList() {
  const [filters, setFilters] = React.useState(DEFAULT_FILTERS);
  const [sort, setSort] = React.useState(DEFAULT_SORT);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  // Cursor mode (GET /entities/stream) for results past the 50,000 offset cap.
  // `stack[i]` is the after_id that loads cursor page i; index 0 starts the stream.
  const [cursor, setCursor] = React.useState(null);

  const [result, setResult] = React.useState(EMPTY_RESULT);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);

  const [facets, setFacets] = React.useState(null);
  const [facetsLoading, setFacetsLoading] = React.useState(false);
  const [summary, setSummary] = React.useState(null);
  const [selected, setSelected] = React.useState(null);

  const requestId = React.useRef(0);

  /* ---- Facets and summary (once) -------------------------------- */

  const loadFacets = React.useCallback(async (refresh = false) => {
    setFacetsLoading(true);
    const res = await getOpenSanctionFacets(refresh);
    if (res?.status === "success" && res.body) setFacets(res.body);
    setFacetsLoading(false);
  }, []);

  React.useEffect(() => {
    loadFacets();
    getOpenSanctionSummary().then((res) => {
      if (res?.status === "success" && res.body) setSummary(res.body);
    });
  }, [loadFacets]);

  const sourceLabel = React.useCallback(
    (code) =>
      facets?.sources?.find((s) => s.value === code)?.label ||
      summary?.sources?.find((s) => s.source === code)?.label ||
      code,
    [facets, summary],
  );

  /* ---- Records -------------------------------------------------- */

  React.useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);

    const params = buildParams(filters, sort, page, pageSize);
    const call = cursor
      ? streamOpenSanctions({
          ...params,
          source: cursor.source,
          after_id: cursor.stack[cursor.index] || "",
        })
      : getAllOpenSanctions(params);

    call.then((res) => {
      // Ignore responses that arrive after a newer request was made.
      if (id !== requestId.current) return;
      setLoading(false);
      if (res?.status !== "success" || !res.body) {
        setError(res?.message || "Could not load records");
        setResult(EMPTY_RESULT);
        return;
      }
      const body = res.body;
      setResult({
        rows: body.results || [],
        pagination: body.pagination || null,
        partialSources: body.partial ? Object.keys(body.source_errors || {}) : [],
        queryTimeMs: body.query_time_ms ?? null,
        nextCursor: body.next_cursor || null,
        hasNext: !!body.has_next,
      });
    });
  }, [filters, sort, page, pageSize, cursor]);

  /* ---- Handlers -------------------------------------------------- */

  const updateFilters = React.useCallback((patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
    setCursor(null);
  }, []);

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSort(DEFAULT_SORT);
    setPage(1);
    setCursor(null);
  };

  const toggleSource = (code) =>
    updateFilters({
      source: filters.source.includes(code)
        ? filters.source.filter((s) => s !== code)
        : [...filters.source, code],
    });

  const columns = React.useMemo(() => buildColumns(setSelected), []);

  /* ---- Pagination maths ----------------------------------------- */

  const p = result.pagination;
  const maxOffset = p?.max_offset_depth || DEFAULT_MAX_OFFSET;
  const maxPage = Math.max(1, Math.floor(maxOffset / pageSize));
  const totalPages = p?.total_pages || 1;
  const lastPage = Math.min(totalPages, maxPage);
  const atOffsetCap = !cursor && p && page >= maxPage && (totalPages > maxPage || p.has_next);
  const singleSource = filters.source.length === 1 ? filters.source[0] : null;

  const canPrev = cursor ? cursor.index > 0 : page > 1;
  const canNext = cursor ? result.hasNext && !!result.nextCursor : page < lastPage;

  const goNext = () => {
    if (cursor) {
      setCursor((c) => ({
        ...c,
        stack: [...c.stack.slice(0, c.index + 1), result.nextCursor],
        index: c.index + 1,
      }));
    } else setPage((n) => n + 1);
  };
  const goPrev = () => {
    if (cursor) setCursor((c) => ({ ...c, index: c.index - 1 }));
    else setPage((n) => Math.max(1, n - 1));
  };
  const startCursor = () => setCursor({ source: singleSource, stack: [null], index: 0 });

  const totalText = p
    ? `${p.total_is_exact ? "" : "about "}${numberFormat.format(p.total)} ${
        p.total === 1 ? "match" : "matches"
      }`
    : null;

  /* ---- Render --------------------------------------------------- */

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-gray-800">Sanctions Data Explorer</h1>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {loading
              ? "Searching..."
              : cursor
                ? `Browsing ${sourceLabel(cursor.source)} by cursor`
                : totalText || "No results"}
            {!loading && result.queryTimeMs != null && (
              <span className="ml-1 text-xs">({(result.queryTimeMs / 1000).toFixed(1)}s)</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <SourceSummary summary={summary} selected={filters.source} onToggle={toggleSource} />
          <RefreshOpenSanctionsDialog />
        </div>
      </div>

      <FilterToolbar
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        sort={sort}
        onSortChange={(v) => {
          setSort(v);
          setPage(1);
          setCursor(null);
        }}
        facets={facets}
        facetsLoading={facetsLoading}
        onRefreshFacets={() => loadFacets(true)}
      />

      {result.partialSources.length > 0 && !loading && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            {result.partialSources.map(sourceLabel).join(", ")} did not respond in time, so these
            results may be incomplete. Narrow the search (pick a source, type a name or add a
            country) and try again.
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {cursor && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <p>
            Cursor mode: every {sourceLabel(cursor.source)} record matching your filters, in record
            order. Sorting does not apply here.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setCursor(null)}>
            Back to sorted results
          </Button>
        </div>
      )}

      <CustomResizableTable
        mainClass="open-sanctions-table"
        tableId="open-sanctions-table"
        columns={columns}
        data={result.rows}
        loading={loading}
        onDoubleClick={(row) => setSelected(row)}
      />

      {!loading && !error && result.rows.length === 0 && (
        <p className="rounded-md border bg-white p-6 text-center text-sm text-muted-foreground">
          No records match these filters.
        </p>
      )}

      {atOffsetCap && (
        <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          {singleSource ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                Page browsing stops at {numberFormat.format(maxOffset)} records. To keep going,
                browse {sourceLabel(singleSource)} with a cursor.
              </p>
              <Button type="button" size="sm" onClick={startCursor}>
                Browse with cursor
              </Button>
            </div>
          ) : (
            <p>
              Page browsing stops at {numberFormat.format(maxOffset)} records. Narrow the filters,
              or pick exactly one source to browse past this point with a cursor.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-white p-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
              setCursor((c) => (c ? { ...c, stack: [null], index: 0 } : c));
            }}
          >
            <SelectTrigger size="sm" aria-label="Rows per page" className="w-20 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {cursor ? (
            <span className="text-muted-foreground">Cursor page {cursor.index + 1}</span>
          ) : (
            <>
              <span className="text-muted-foreground">Page</span>
              <PageJump page={page} max={lastPage} onJump={setPage} />
              <span className="text-muted-foreground">
                of {p && !p.total_is_exact ? "about " : ""}
                {numberFormat.format(lastPage)}
                {totalPages > maxPage && " (offset limit)"}
              </span>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={goPrev}
            disabled={!canPrev || loading}
            aria-label="Previous page"
          >
            <IconChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={goNext}
            disabled={!canNext || loading}
            aria-label="Next page"
          >
            <IconChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <EntityDetailSheet
        recordId={selected?.record_id || null}
        preview={selected}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </div>
  );
}
