"use client";

/**
 * Full record view backed by GET /api/v1/data/entities/{record_id}.
 * Shows every alias; identifiers come back as type and issuer country only
 * (the API never returns identifier numbers).
 *
 * Layout: a fixed header (identity, listing status, key facts) above tabs that
 * group the remaining metadata by the question a reviewer is asking:
 * who is this (Overview, Names & IDs), why are they listed (Sanctions),
 * who are they linked to (Connections) and how fresh is it (Record).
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
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getOpenSanctionEntity } from "@/app/dashboard/client/aml-records/action";
import { CATEGORY_LABELS } from "./FilterToolbar";
import { formatDate, titleCase, toList, uniq } from "./utils";
import {
  EmptyNote,
  Fact,
  KeyValueList,
  Panel,
  RecordFields,
  RecordList,
  Section,
  Tags,
} from "./EntityDetailParts";

const isSafeUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Colour only the categories that change how a reviewer treats the hit. */
const categoryTone = (label) => {
  if (label === CATEGORY_LABELS.SAN || label === CATEGORY_LABELS.CRIME) return "danger";
  if (label === CATEGORY_LABELS.PEP) return "warning";
  return "neutral";
};

const TAB_TRIGGER =
  "relative h-10 rounded-none bg-transparent px-0 text-[13px] text-muted-foreground shadow-none hover:bg-transparent hover:text-gray-900 data-[state=active]:bg-transparent data-[state=active]:text-gray-900 data-[state=active]:shadow-none data-[state=active]:hover:bg-transparent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full data-[state=active]:after:bg-primary";

function TabCount({ value }) {
  if (!value) return null;
  return (
    <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] font-medium tabular-nums text-neutral-600">
      {value}
    </span>
  );
}

function LoadingBody() {
  return (
    <div className="space-y-6 px-5 py-5">
      {[4, 6, 3].map((rows, s) => (
        <div key={s} className="space-y-2.5">
          <Skeleton className="h-4 w-32" />
          <div className="space-y-2 rounded-lg border p-3">
            {Array.from({ length: rows }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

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
  const sourceLabel = r?.source_label || preview?.source_label;
  const entityType = r?.entity_type || preview?.entity_type;

  const names = r?.names || [];
  const aliases = names.filter((n) => !n.is_primary);
  const countries = uniq([
    ...toList(r?.countries),
    ...toList(r?.citizenship),
    ...toList(r?.nationalities),
  ]);
  const categories = toList(r?.categories).map((c) => CATEGORY_LABELS[c] || c);
  const sources = toList(r?.source_urls).filter(isSafeUrl);
  const isVessel = !!(r?.imo_number || r?.vessel_type || r?.vessel_flag || r?.mmsi || r?.call_sign);

  const idCount = toList(r?.identification_numbers).length + toList(r?.addresses).length;
  const connectionCount = toList(r?.relationships).length + toList(r?.adverse_media).length;
  const sanctionCount =
    toList(r?.sanctions_programs).length +
    toList(r?.pep_roles).length +
    toList(r?.enforcements).length;

  const born = formatDate(r?.date_of_birth) || r?.date_of_birth || toList(r?.birth_years).join(", ");
  const facts = r
    ? [
        ["Countries", countries.join(", ")],
        isVessel ? ["Flag", r.vessel_flag] : ["Born", born],
        ["Programs", toList(r.sanctions_programs).length || null],
        ["Last change", formatDate(r.last_change)],
      ].filter(([, v]) => v !== null && v !== undefined && v !== "")
    : [];

  return (
    <Sheet open={!!recordId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-hidden sm:max-w-2xl">
        {/* ── Identity ─────────────────────────────────────────── */}
        <SheetHeader className="gap-3 px-5 pt-5 pb-4">
          <div className="space-y-1.5 pr-8">
            <SheetTitle className="text-lg leading-snug tracking-tight">{titleCase(name)}</SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {entityType && <span className="font-medium text-gray-700">{entityType}</span>}
                {entityType && sourceLabel && <span aria-hidden>·</span>}
                {sourceLabel && <span>{sourceLabel}</span>}
                {(entityType || sourceLabel) && <span aria-hidden>·</span>}
                <span className="font-mono text-[11px] text-neutral-500">{recordId}</span>
              </div>
            </SheetDescription>
          </div>

          {r && (
            <div className="flex flex-wrap gap-1.5">
              {r.is_delisted ? (
                <StatusPill variant="muted">Delisted</StatusPill>
              ) : (
                <StatusPill variant="danger">Active listing</StatusPill>
              )}
              {r.is_deceased && <StatusPill variant="dark">Deceased</StatusPill>}
              {r.pep_is_active && <StatusPill variant="warning">Active PEP</StatusPill>}
            </div>
          )}

          {facts.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-neutral-50 px-4 py-3 sm:grid-cols-4">
              {facts.map(([label, value]) => (
                <Fact key={label} label={label}>
                  <span title={String(value)}>{value}</span>
                </Fact>
              ))}
            </div>
          )}
        </SheetHeader>

        {state.loading && (
          <div className="min-h-0 flex-1 overflow-y-auto border-t">
            <LoadingBody />
          </div>
        )}

        {state.error && (
          <div className="border-t px-5 py-5">
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {state.error}
            </p>
          </div>
        )}

        {r && (
          <Tabs key={recordId} defaultValue="overview" className="min-h-0 flex-1 gap-0">
            <TabsList className="h-auto w-full justify-start gap-5 overflow-x-auto rounded-none border-b bg-transparent p-0 px-5">
              <TabsTrigger value="overview" className={TAB_TRIGGER}>
                Overview
              </TabsTrigger>
              <TabsTrigger value="names" className={TAB_TRIGGER}>
                Names &amp; IDs <TabCount value={names.length + idCount} />
              </TabsTrigger>
              <TabsTrigger value="sanctions" className={TAB_TRIGGER}>
                Sanctions <TabCount value={sanctionCount} />
              </TabsTrigger>
              <TabsTrigger value="connections" className={TAB_TRIGGER}>
                Connections <TabCount value={connectionCount} />
              </TabsTrigger>
              <TabsTrigger value="record" className={TAB_TRIGGER}>
                Record
              </TabsTrigger>
            </TabsList>

            {/* ── Overview: risk first, then who/what ───────────── */}
            <TabsContent value="overview" className="space-y-6 overflow-y-auto px-5 py-5">
              <Section title="Risk">
                <KeyValueList
                  fields={[
                    [
                      "Categories",
                      categories.length ? <Tags items={categories} toneFor={categoryTone} /> : null,
                    ],
                    ["Topics", toList(r.topics).length ? <Tags items={r.topics} /> : null],
                    ["Sanction types", toList(r.sanctions_types).join(", ")],
                  ]}
                />
              </Section>

              <Section title="Profile">
                <KeyValueList
                  fields={[
                    ["Entity type", r.entity_type],
                    ["Gender", r.gender],
                    ["Date of birth", formatDate(r.date_of_birth) || r.date_of_birth],
                    ["Birth years", toList(r.birth_years).join(", ")],
                    ["Place of birth", titleCase(r.place_of_birth)],
                    ["Countries", countries.join(", ")],
                    ["Wikidata", r.wikidata_id, { mono: true }],
                    [
                      "Additional info",
                      r.additional_info ? (
                        <span className="whitespace-pre-line">{r.additional_info}</span>
                      ) : null,
                    ],
                  ]}
                />
              </Section>

              {isVessel && (
                <Section title="Vessel">
                  <KeyValueList
                    fields={[
                      ["IMO", r.imo_number, { mono: true }],
                      ["Type", r.vessel_type],
                      ["Flag", r.vessel_flag],
                      ["MMSI", r.mmsi, { mono: true }],
                      ["Call sign", r.call_sign, { mono: true }],
                    ]}
                  />
                </Section>
              )}
            </TabsContent>

            {/* ── Names & identifiers ───────────────────────────── */}
            <TabsContent value="names" className="space-y-6 overflow-y-auto px-5 py-5">
              <Section title="Names and aliases" count={names.length}>
                {names.length > 0 ? (
                  <Panel>
                    <ul className="divide-y divide-neutral-100">
                      {names.map((n, i) => (
                        <li key={i} className="flex items-start justify-between gap-4 px-3 py-2">
                          <span
                            className={
                              n.is_primary
                                ? "break-words text-sm font-medium text-gray-900"
                                : n.is_low_quality
                                  ? "break-words text-sm text-muted-foreground"
                                  : "break-words text-sm text-gray-800"
                            }
                          >
                            {n.name}
                            {n.is_low_quality && (
                              <span className="ml-2 rounded bg-neutral-100 px-1.5 py-px align-middle text-[11px] text-neutral-500">
                                Weak alias
                              </span>
                            )}
                          </span>
                          <span
                            className={
                              n.is_primary
                                ? "shrink-0 rounded bg-primary/10 px-1.5 py-px text-[11px] font-medium text-primary"
                                : "shrink-0 pt-px text-xs text-muted-foreground"
                            }
                          >
                            {n.is_primary ? "Primary" : n.alias_type}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                ) : null}
                {!aliases.length && <EmptyNote>No aliases</EmptyNote>}
              </Section>

              <Section
                title="Identification documents"
                count={toList(r.identification_numbers).length || null}
                description="Numbers are withheld by the API; only type and issuing country are shown."
              >
                <RecordList items={toList(r.identification_numbers)} />
              </Section>

              <Section title="Addresses" count={toList(r.addresses).length || null}>
                <RecordList items={toList(r.addresses)} />
              </Section>
            </TabsContent>

            {/* ── Why listed ────────────────────────────────────── */}
            <TabsContent value="sanctions" className="space-y-6 overflow-y-auto px-5 py-5">
              <Section title="Sanctions">
                <KeyValueList
                  fields={[
                    [
                      "Programs",
                      toList(r.sanctions_programs).length ? (
                        <Tags items={r.sanctions_programs} tone="danger" />
                      ) : null,
                    ],
                    ["Lists", uniq(r.sanctions_lists).join("; ")],
                    ["Legal authorities", uniq(toList(r.legal_authorities)).join("; ")],
                    ["Datasets", uniq(r.datasets).join(", ")],
                  ]}
                />
              </Section>

              {r.listing_info && (
                <Section title="Listing details">
                  <Panel className="px-3 py-2.5">
                    <RecordFields value={r.listing_info} />
                  </Panel>
                </Section>
              )}

              <Section title="PEP roles" count={toList(r.pep_roles).length || null}>
                <RecordList items={toList(r.pep_roles)} />
              </Section>

              <Section title="Enforcements" count={toList(r.enforcements).length || null}>
                <RecordList items={toList(r.enforcements)} />
              </Section>
            </TabsContent>

            {/* ── Links to other parties and media ──────────────── */}
            <TabsContent value="connections" className="space-y-6 overflow-y-auto px-5 py-5">
              <Section title="Relationships" count={toList(r.relationships).length || null}>
                <RecordList items={toList(r.relationships)} />
              </Section>

              <Section title="Adverse media" count={toList(r.adverse_media).length || null}>
                <RecordList items={toList(r.adverse_media)} />
              </Section>
            </TabsContent>

            {/* ── Provenance and freshness ──────────────────────── */}
            <TabsContent value="record" className="space-y-6 overflow-y-auto px-5 py-5">
              <Section title="Record dates">
                <KeyValueList
                  fields={[
                    ["First seen", formatDate(r.first_seen)],
                    ["Last seen", formatDate(r.last_seen)],
                    ["Last change", formatDate(r.last_change)],
                    ["Source updated", formatDate(r.last_updated)],
                    ["Ingested", formatDate(r.first_ingested_at)],
                    ["Synced", formatDate(r.updated_at)],
                  ]}
                />
              </Section>

              <Section title="Sources" count={sources.length || null}>
                {sources.length ? (
                  <Panel>
                    <ul className="divide-y divide-neutral-100">
                      {sources.map((url) => (
                        <li key={url}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start gap-3 px-3 py-2 hover:bg-neutral-50"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-gray-900 group-hover:text-primary">
                                {hostOf(url)}
                              </span>
                              <span className="block break-all text-xs text-muted-foreground">
                                {url}
                              </span>
                            </span>
                            <IconExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                ) : (
                  <EmptyNote />
                )}
              </Section>
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
}
