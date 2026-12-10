"use client";

/**
 * Filter controls for the data explorer (/api/v1/data/entities).
 *
 * Values inside one filter are OR-ed by the API, different filters are AND-ed.
 * The toolbar is fully controlled: the parent owns `filters` and refetches on change.
 * Free-text inputs are debounced so typing does not fire a request per keystroke.
 */

import React from "react";
import { IconRefresh, IconSearch, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import FacetMultiSelect from "./FacetMultiSelect";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const DEFAULT_FILTERS = {
  q: "",
  search_mode: "prefix",
  source: [],
  entity_type: [],
  category: [],
  topic: [],
  dataset: [],
  country: [],
  sanctions_program: [],
  sanctions_list: [],
  gender: "",
  birth_year: "",
  pep_only: false,
  sanctioned_only: false,
  has_imo: false,
  imo_number: "",
  include_delisted: false,
  updated_after: "",
};

/** Number of filters that differ from the defaults (search mode excluded). */
export const countActiveFilters = (filters) =>
  Object.entries(filters).filter(([key, v]) => {
    if (key === "search_mode") return false;
    if (Array.isArray(v)) return v.length > 0;
    return v !== "" && v !== false && v != null;
  }).length;

const SOURCE_FALLBACK = [
  { value: "SDN", label: "OFAC SDN" },
  { value: "GLOBAL", label: "Global Watchlist" },
  { value: "AUSTRALIAN", label: "Australian Consolidated List" },
  { value: "OPENSANCTIONS", label: "OpenSanctions" },
];
const ENTITY_TYPES = ["Individual", "Organization", "Vessel", "Aircraft"];

export const CATEGORY_LABELS = {
  PEP: "PEP",
  SAN: "Sanctions",
  SIC: "Special Interest",
  AM: "Adverse Media",
  REG: "Regulatory",
  CRIME: "Crime",
  EXP: "EXP",
  LE: "Law Enforcement",
};

export const SORT_OPTIONS = [
  { value: "name_asc", label: "Name A → Z" },
  { value: "name_desc", label: "Name Z → A" },
  { value: "updated_desc", label: "Recently updated" },
  { value: "updated_asc", label: "Least recently updated" },
  { value: "recent_first", label: "Newest first" },
];

const SEARCH_MODES = [
  { value: "prefix", label: "Starts with" },
  { value: "exact", label: "Exact" },
  { value: "contains", label: "Contains (slow)" },
];

// Radix <SelectItem> forbids value="", so "any" stands for no filter.
const ANY = "__any__";

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

/** Text input that only reports its value after the user stops typing. */
function DebouncedInput({ value, onChange, delay = 450, as: Component = Input, ...props }) {
  const [draft, setDraft] = React.useState(value);
  const timer = React.useRef(null);

  React.useEffect(() => setDraft(value), [value]);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Component
      {...props}
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onChange(next), delay);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          clearTimeout(timer.current);
          onChange(draft);
        }
        props.onKeyDown?.(e);
      }}
    />
  );
}

function Field({ label, children, className }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label className="whitespace-nowrap text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ToggleField({ id, label, checked, onChange, hint }) {
  const control = (
    <div className="flex h-8 items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="cursor-pointer whitespace-nowrap text-xs text-gray-700">
        {label}
      </Label>
    </div>
  );
  if (!hint) return control;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{control}</TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar                                                             */
/* ------------------------------------------------------------------ */

export default function FilterToolbar({
  filters,
  onChange,
  onReset,
  sort,
  onSortChange,
  facets,
  facetsLoading,
  onRefreshFacets,
}) {
  const set = (key) => (value) => onChange({ [key]: value });

  const sources = facets?.sources?.length ? facets.sources : SOURCE_FALLBACK;
  const categoryCounts = Object.fromEntries(
    (facets?.categories || []).map((c) => [c.value, c.count]),
  );
  const categoryOptions = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
    value,
    label,
    count: categoryCounts[value],
  }));
  const entityTypes = facets?.entity_types?.length ? facets.entity_types : ENTITY_TYPES;

  const activeCount = countActiveFilters(filters);
  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-sidebar-bg p-3">
      {/* Row 1: search, main filters, sort, actions */}
      <div className="flex flex-wrap items-center justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Name or alias">
            <ButtonGroup>
              <InputGroup className="w-72 bg-white">
                <DebouncedInput
                  as={InputGroupInput}
                  value={filters.q}
                  onChange={set("q")}
                  placeholder="Search all names and aliases"
                  aria-label="Search by name or alias"
                />
                <InputGroupAddon>
                  <IconSearch />
                </InputGroupAddon>
                {filters.q && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label="Clear search"
                      onClick={() => onChange({ q: "" })}
                    >
                      <IconX />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
              <Select value={filters.search_mode} onValueChange={set("search_mode")}>
                <SelectTrigger aria-label="Search mode" className="w-36 bg-white text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEARCH_MODES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ButtonGroup>
          </Field>

          {/* <Field label="Source">
            <FacetMultiSelect
              label="Source"
              placeholder="Search sources"
              options={sources.map((s) => ({ value: s.value, label: s.label || s.value }))}
              value={filters.source}
              onChange={set("source")}
            />
          </Field> */}
          <Field label="Entity type">
            <FacetMultiSelect
              label="Entity type"
              placeholder="Search entity types"
              options={entityTypes.map((t) => ({ value: t, label: t }))}
              value={filters.entity_type}
              onChange={set("entity_type")}
            />
          </Field>
          <Field label="Category">
            <FacetMultiSelect
              label="Category"
              placeholder="Search categories"
              options={categoryOptions}
              value={filters.category}
              onChange={set("category")}
            />
          </Field>

          <Field label="Sort by">
            <Select value={sort} onValueChange={onSortChange}>
              <SelectTrigger size="sm" aria-label="Sort by" className="w-48 bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="ml-auto flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={onRefreshFacets}
                  disabled={facetsLoading}
                  aria-label="Refresh filter values"
                >
                  <IconRefresh className={cn("size-3.5", facetsLoading && "animate-spin")} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Recompute dropdown values and counts (can take up to two minutes)
              </TooltipContent>
            </Tooltip>
            {activeCount > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={onReset}>
                <IconX className="size-3.5" /> Reset ({activeCount})
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <ToggleField
            id="os-pep-only"
            label="PEP only"
            checked={filters.pep_only}
            onChange={set("pep_only")}
            hint="Applied together with the category filter"
          />
          <ToggleField
            id="os-sanctioned-only"
            label="Sanctioned only"
            checked={filters.sanctioned_only}
            onChange={set("sanctioned_only")}
            hint="Applied together with the category filter"
          />
          <ToggleField
            id="os-include-delisted"
            label="Include delisted"
            checked={filters.include_delisted}
            onChange={set("include_delisted")}
          />
        </div>
      </div>

      {/* Row 2: detail filters */}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Country">
          <FacetMultiSelect
            label="Country"
            creatable
            placeholder="Country, citizenship or nationality"
            options={facets?.countries || []}
            value={filters.country}
            onChange={set("country")}
          />
        </Field>
        <Field label="Sanctions program">
          <FacetMultiSelect
            label="Program"
            creatable
            options={facets?.sanctions_programs || []}
            value={filters.sanctions_program}
            onChange={set("sanctions_program")}
          />
        </Field>
        <Field label="Sanctions list">
          <FacetMultiSelect
            label="List"
            creatable
            options={facets?.sanctions_lists || []}
            value={filters.sanctions_list}
            onChange={set("sanctions_list")}
          />
        </Field>
        <Field label="Topic">
          <FacetMultiSelect
            label="Topic"
            creatable
            placeholder="e.g. role.pep"
            options={facets?.topics || []}
            value={filters.topic}
            onChange={set("topic")}
          />
        </Field>
        <Field label="Dataset">
          <FacetMultiSelect
            label="Dataset"
            creatable
            placeholder="e.g. us_ofac_sdn"
            options={facets?.datasets || []}
            value={filters.dataset}
            onChange={set("dataset")}
          />
        </Field>

        <Separator orientation="vertical" className="hidden h-8 self-end lg:block" />

        <Field label="Gender">
          <Select
            value={filters.gender || ANY}
            onValueChange={(v) => onChange({ gender: v === ANY ? "" : v })}
          >
            <SelectTrigger size="sm" aria-label="Gender" className="w-32 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any gender</SelectItem>
              <SelectItem value="Male">Male</SelectItem>
              <SelectItem value="Female">Female</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Birth year">
          <DebouncedInput
            type="number"
            min={1800}
            max={2100}
            inputMode="numeric"
            placeholder="e.g. 1961"
            value={filters.birth_year}
            onChange={set("birth_year")}
            className="h-8 w-28 bg-white text-sm"
          />
        </Field>
        <Field label="Updated after">
          <Input
            type="date"
            value={filters.updated_after}
            onChange={(e) => onChange({ updated_after: e.target.value })}
            className="h-8 w-40 bg-white text-sm"
          />
        </Field>

        <Separator orientation="vertical" className="hidden h-8 self-end lg:block" />

        <Field label="IMO number">
          <DebouncedInput
            placeholder="9123456 or IMO 912-3456"
            value={filters.imo_number}
            onChange={set("imo_number")}
            className="h-8 w-48 bg-white text-sm"
          />
        </Field>
        <ToggleField
          id="os-has-imo"
          label="Has IMO number"
          checked={filters.has_imo}
          onChange={set("has_imo")}
        />
      </div>
    </div>
  );
}
