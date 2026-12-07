"use client";

import React from "react";
import { IconCheck, IconChevronDown, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

const numberFormat = new Intl.NumberFormat("en");

/**
 * Searchable multi-select for facet values (countries, programs, lists...).
 * Selected values are OR-ed by the API. With `creatable`, a value that is not in
 * the facet list (e.g. a country code like "bd", or a topic like "role.pep")
 * can be typed and added.
 */
export default function FacetMultiSelect({
  label,
  options = [],
  value = [],
  onChange,
  creatable = false,
  placeholder = "Search...",
  emptyText = "No values",
  className,
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const selected = React.useMemo(() => new Set(value), [value]);

  // Keep selected custom values visible even if they are not facet values.
  const allOptions = React.useMemo(() => {
    const known = new Set(options.map((o) => o.value));
    const custom = value.filter((v) => !known.has(v)).map((v) => ({ value: v }));
    return [...custom, ...options];
  }, [options, value]);

  const trimmed = search.trim();
  const canCreate =
    creatable &&
    trimmed &&
    !allOptions.some((o) => o.value.toLowerCase() === trimmed.toLowerCase());

  const toggle = (v) => {
    const next = new Set(selected);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    onChange([...next]);
  };

  const create = () => {
    if (!canCreate) return;
    onChange([...value, trimmed]);
    setSearch("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            "h-8 justify-between gap-1.5 bg-white font-normal",
            value.length > 0 && "border-primary/50",
            className,
          )}
        >
          <span className="truncate">
            {label}
            {value.length > 0 && (
              <span className="ml-1.5 rounded bg-primary/10 px-1.5 text-xs font-semibold text-primary">
                {value.length === 1
                  ? options.find((o) => o.value === value[0])?.label || value[0]
                  : value.length}
              </span>
            )}
          </span>
          <IconChevronDown className="size-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={placeholder}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCreate) {
                e.preventDefault();
                create();
              }
            }}
          />
          <CommandList className="max-h-64">
            <CommandEmpty>{creatable ? "Type a value and press Enter" : emptyText}</CommandEmpty>
            {canCreate && (
              <CommandGroup>
                <CommandItem value={`__create__${trimmed}`} onSelect={create}>
                  <IconPlus className="size-3.5" />
                  Add &ldquo;{trimmed}&rdquo;
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup>
              {allOptions.map((o) => {
                const isSelected = selected.has(o.value);
                return (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    keywords={o.label ? [o.label] : undefined}
                    onSelect={() => toggle(o.value)}
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border",
                        isSelected ? "border-primary bg-primary text-white" : "border-input",
                      )}
                    >
                      {isSelected && <IconCheck className="size-3" />}
                    </span>
                    <span className="flex-1 truncate" title={o.label || o.value}>
                      {o.label || o.value}
                    </span>
                    {o.count != null && (
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {numberFormat.format(o.count)}
                      </span>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
          {value.length > 0 && (
            <div className="border-t p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-full text-xs"
                onClick={() => onChange([])}
              >
                <IconX className="size-3" /> Clear {value.length} selected
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
