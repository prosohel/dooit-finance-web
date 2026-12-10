"use server";

/**
 * Data explorer API (read-only).
 * Docs: GET /api/v1/data/{entities, entities/{id}, entities/stream, facets, summary}
 *
 * Every response is wrapped as { status, message, body, error }. These actions
 * return that envelope unchanged so the UI can read `body` and surface `message`.
 * They never throw for HTTP errors, because Next.js hides thrown error messages
 * from the client in production.
 */

const BASE = `${process.env.AML_API_URL}/data`;

// Only these query keys are forwarded, so the client cannot inject arbitrary params.
const ENTITY_PARAMS = [
  "q",
  "search_mode",
  "source",
  "entity_type",
  "category",
  "topic",
  "dataset",
  "country",
  "sanctions_program",
  "sanctions_list",
  "gender",
  "birth_year",
  "pep_only",
  "sanctioned_only",
  "has_imo",
  "imo_number",
  "include_delisted",
  "updated_after",
  "sort",
  "page",
  "page_size",
];
const STREAM_PARAMS = [...ENTITY_PARAMS.filter((k) => k !== "page"), "after_id"];

const buildQuery = (params = {}, allowed) => {
  const qs = new URLSearchParams();
  allowed.forEach((key) => {
    let value = params[key];
    if (Array.isArray(value)) value = value.filter(Boolean).join(",");
    if (value === undefined || value === null || value === "" || value === false) return;
    qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : "";
};

const request = async (path) => {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_API_KEY}`,
      },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        status: "error",
        message: json?.message || json?.detail || `Request failed (${res.status})`,
        body: null,
        error: json?.error || res.status,
      };
    }
    return json;
  } catch {
    return { status: "error", message: "Could not reach the sanctions service", body: null };
  }
};

/** GET /entities: filter, sort and paginate records across all sources. */
export const getAllOpenSanctions = async (params = {}) =>
  request(`/entities${buildQuery(params, ENTITY_PARAMS)}`);

/** GET /entities/{record_id}: full detail with all aliases. */
export const getOpenSanctionEntity = async (recordId) => {
  if (!recordId || typeof recordId !== "string") {
    return { status: "error", message: "Missing record id", body: null };
  }
  return request(`/entities/${encodeURIComponent(recordId)}`);
};

/** GET /entities/stream: cursor paging past offset 50,000. One source per cursor. */
export const streamOpenSanctions = async (params = {}) =>
  request(`/entities/stream${buildQuery(params, STREAM_PARAMS)}`);

/** GET /facets: dropdown values with counts (cached 15 min server-side). */
export const getOpenSanctionFacets = async (refresh = false) =>
  request(`/facets${refresh ? "?refresh=true" : ""}`);

/** GET /summary: record counts per source. */
export const getOpenSanctionSummary = async () => request(`/summary`);

/**
 * POST /submit-opensanctions-link/: validates a targets.nested.json link, downloads it
 * and applies only changed records in the background. Records removed upstream are
 * flagged is_delisted, never deleted. Returns 409 while a refresh is already running.
 */
export const submitOpenSanctionsLink = async ({
  url,
  validate_only = false,
  skip_download = false,
} = {}) => {
  let parsed;
  try {
    parsed = new URL(String(url || "").trim());
  } catch {
    return { status: "error", message: "Enter a valid URL", body: null };
  }
  if (parsed.protocol !== "https:" || !parsed.pathname.endsWith("/targets.nested.json")) {
    return {
      status: "error",
      message: "The link must be an https URL ending in targets.nested.json",
      body: null,
    };
  }

  try {
    const res = await fetch(`${process.env.AML_API_URL}/submit-opensanctions-link/`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_API_KEY}`,
      },
      body: JSON.stringify({
        url: parsed.toString(),
        validate_only: !!validate_only,
        skip_download: !!skip_download,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.status === 409) {
      return {
        status: "conflict",
        message: json?.message || "A refresh is already running. Try again when it finishes.",
        body: json?.body ?? null,
      };
    }
    if (!res.ok) {
      const detail = Array.isArray(json?.detail) ? json.detail[0]?.msg : json?.detail;
      return {
        status: "error",
        message: json?.message || detail || `Request failed (${res.status})`,
        body: json?.body ?? null,
      };
    }
    return json || { status: "success", message: "Submitted", body: null };
  } catch {
    return { status: "error", message: "Could not reach the sanctions service", body: null };
  }
};
