"use client";

/**
 * Full record view backed by GET /api/v1/data/entities/{record_id}.
 * Shows every alias; identifiers come back as type and issuer country only
 * (the API never returns identifier numbers).
 */

import React from "react";
import { IconExternalLink } from "@tabler/icons-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { getOpenSanctionEntity } from "@/app/dashboard/client/aml-records/action";
import { CATEGORY_LABELS } from "./FilterToolbar";
import { formatDate, titleCase, toList, uniq } from "./utils";

function Section({ title, children, count }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
        {count != null && <span className="ml-1 font-normal">({count})</span>}
      </h3>
      {children}
    </section>
  );
}

function Row({ label, value }) {
  if (value === null || value === undefined || value === "" || value?.length === 0) return null;
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-words text-gray-800">{value}</span>
    </div>
  );
}

function Tags({ items, className }) {
  const list = uniq(items);
  if (!list.length) return <p className="text-sm text-muted-foreground">None</p>;
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((item) => (
        <Badge key={item} className={className || "border bg-neutral-100 text-neutral-700"}>
          {item}
        </Badge>
      ))}
    </div>
  );
}

/** Renders an object of unknown shape (address, role, relationship) as label/value lines. */
function ObjectCard({ value }) {
  if (value == null) return null;
  if (typeof value !== "object") return <p className="text-sm text-gray-800">{String(value)}</p>;
  const entries = Object.entries(value).filter(
    ([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length) && typeof v !== "object",
  );
  if (!entries.length) return null;
  return (
    <div className="space-y-0.5 rounded-md border bg-neutral-50 p-2 text-xs">
      {entries.map(([k, v]) => (
        <p key={k}>
          <span className="text-muted-foreground">{k.replace(/_/g, " ")}: </span>
          <span className="text-gray-800">{String(v)}</span>
        </p>
      ))}
    </div>
  );
}

function ObjectList({ items }) {
  if (!items?.length) return <p className="text-sm text-muted-foreground">None</p>;
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <ObjectCard key={i} value={item} />
      ))}
    </div>
  );
}

const isSafeUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

export default function EntityDetailSheet({ recordId, preview, onOpenChange }) {
  const [state, setState] = React.useState({ loading: false, data: null, error: null });

  React.useEffect(() => {
    if (!recordId) return;
    let cancelled = false;
    setState({ loading: true, data: null, error: null });
    getOpenSanctionEntity(recordId).then((res) => {
      if (cancelled) return;
      if (res?.status === "success" && res.body) {
        setState({ loading: false, data: res.body, error: null });
      } else {
        setState({ loading: false, data: null, error: res?.message || "Could not load record" });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [recordId]);

  const r = state.data;
  const name = r?.primary_name || preview?.name || recordId;
  const aliases = (r?.names || []).filter((n) => !n.is_primary);
  const countries = uniq([
    ...toList(r?.countries),
    ...toList(r?.citizenship),
    ...toList(r?.nationalities),
  ]);

  return (
    <Sheet open={!!recordId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b">
          <SheetTitle className="pr-6 text-base">{titleCase(name)}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono">{recordId}</span>
              {(r?.source_label || preview?.source_label) && (
                <Badge className="border bg-neutral-100 text-neutral-700">
                  {r?.source_label || preview?.source_label}
                </Badge>
              )}
              {(r?.entity_type || preview?.entity_type) && (
                <Badge className="border bg-neutral-100 text-neutral-700">
                  {r?.entity_type || preview?.entity_type}
                </Badge>
              )}
            </div>
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          {state.loading && (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          )}

          {state.error && (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {state.error}
            </p>
          )}

          {r && (
            <>
              <div className="flex flex-wrap gap-1">
                {r.is_delisted ? (
                  <StatusPill variant="muted">Delisted</StatusPill>
                ) : (
                  <StatusPill variant="danger">Active listing</StatusPill>
                )}
                {r.is_deceased && <StatusPill variant="dark">Deceased</StatusPill>}
                {r.pep_is_active && <StatusPill variant="warning">Active PEP</StatusPill>}
              </div>

              <Section title="Names and aliases" count={(r.names || []).length}>
                <ul className="divide-y rounded-md border">
                  {(r.names || []).map((n, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 px-3 py-1.5">
                      <span className="break-words text-sm text-gray-800">
                        {n.name}
                        {n.is_low_quality && (
                          <span className="ml-1 text-xs text-muted-foreground">(weak alias)</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {n.is_primary ? "Primary" : n.alias_type}
                      </span>
                    </li>
                  ))}
                </ul>
                {!aliases.length && <p className="text-xs text-muted-foreground">No aliases</p>}
              </Section>

              <Section title="Risk">
                <Row
                  label="Categories"
                  value={
                    toList(r.categories).length ? (
                      <Tags items={toList(r.categories).map((c) => CATEGORY_LABELS[c] || c)} />
                    ) : null
                  }
                />
                <Row
                  label="Topics"
                  value={toList(r.topics).length ? <Tags items={r.topics} /> : null}
                />
                <Row label="Sanction types" value={toList(r.sanctions_types).join(", ")} />
              </Section>

              <Section title="Profile">
                <Row label="Entity type" value={r.entity_type} />
                <Row label="Gender" value={r.gender} />
                <Row label="Date of birth" value={formatDate(r.date_of_birth) || r.date_of_birth} />
                <Row label="Birth years" value={toList(r.birth_years).join(", ")} />
                <Row label="Place of birth" value={titleCase(r.place_of_birth)} />
                <Row label="Countries" value={countries.join(", ")} />
                <Row label="Wikidata" value={r.wikidata_id} />
                <Row label="Additional info" value={r.additional_info} />
              </Section>

              {(r.imo_number || r.vessel_type || r.vessel_flag || r.mmsi || r.call_sign) && (
                <Section title="Vessel">
                  <Row label="IMO" value={r.imo_number} />
                  <Row label="Type" value={r.vessel_type} />
                  <Row label="Flag" value={r.vessel_flag} />
                  <Row label="MMSI" value={r.mmsi} />
                  <Row label="Call sign" value={r.call_sign} />
                </Section>
              )}

              {toList(r.pep_roles).length > 0 && (
                <Section title="PEP roles" count={r.pep_roles.length}>
                  <ObjectList items={r.pep_roles} />
                </Section>
              )}

              <Section title="Sanctions">
                <Row
                  label="Programs"
                  value={
                    toList(r.sanctions_programs).length ? (
                      <Tags
                        items={r.sanctions_programs}
                        className="border border-red-100 bg-red-50/60 text-red-800"
                      />
                    ) : null
                  }
                />
                <Row label="Lists" value={uniq(r.sanctions_lists).join("; ")} />
                <Row
                  label="Legal authorities"
                  value={uniq(toList(r.legal_authorities)).join("; ")}
                />
                <Row label="Datasets" value={uniq(r.datasets).join(", ")} />
                {r.listing_info && <ObjectCard value={r.listing_info} />}
              </Section>

              {toList(r.identification_numbers).length > 0 && (
                <Section title="Identification documents" count={r.identification_numbers.length}>
                  <p className="text-xs text-muted-foreground">
                    Numbers are withheld by the API; only type and issuing country are shown.
                  </p>
                  <ObjectList items={r.identification_numbers} />
                </Section>
              )}

              {toList(r.addresses).length > 0 && (
                <Section title="Addresses" count={r.addresses.length}>
                  <ObjectList items={r.addresses} />
                </Section>
              )}

              {toList(r.relationships).length > 0 && (
                <Section title="Relationships" count={r.relationships.length}>
                  <ObjectList items={r.relationships} />
                </Section>
              )}

              {toList(r.enforcements).length > 0 && (
                <Section title="Enforcements" count={r.enforcements.length}>
                  <ObjectList items={r.enforcements} />
                </Section>
              )}

              {toList(r.adverse_media).length > 0 && (
                <Section title="Adverse media" count={r.adverse_media.length}>
                  <ObjectList items={r.adverse_media} />
                </Section>
              )}

              <Section title="Record dates">
                <Row label="First seen" value={formatDate(r.first_seen)} />
                <Row label="Last seen" value={formatDate(r.last_seen)} />
                <Row label="Last change" value={formatDate(r.last_change)} />
                <Row label="Source updated" value={formatDate(r.last_updated)} />
                <Row label="Ingested" value={formatDate(r.first_ingested_at)} />
                <Row label="Synced" value={formatDate(r.updated_at)} />
              </Section>

              {toList(r.source_urls).filter(isSafeUrl).length > 0 && (
                <Section title="Sources">
                  <ul className="space-y-1">
                    {r.source_urls.filter(isSafeUrl).map((url) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 break-all text-sm text-primary hover:underline"
                        >
                          {url}
                          <IconExternalLink className="size-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
