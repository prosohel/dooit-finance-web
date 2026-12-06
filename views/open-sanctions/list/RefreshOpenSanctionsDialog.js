"use client";

/**
 * Button + dialog for POST /api/v1/submit-opensanctions-link/.
 * The API validates the targets.nested.json link, downloads it and applies only
 * changed records in the background (removed records are flagged delisted).
 */

import React from "react";
import { toast } from "sonner";
import { IconCloudDownload, IconLoader2 } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { submitOpenSanctionsLink } from "@/app/dashboard/client/open-sanctions/action";

const URL_HINT = "https://data.opensanctions.org/artifacts/[PATH]/targets.nested.json";

const looksValid = (value) => {
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" && u.pathname.endsWith("/targets.nested.json");
  } catch {
    return false;
  }
};

export default function RefreshOpenSanctionsDialog({ onSubmitted }) {
  const [open, setOpen] = React.useState(false);
  const [url, setUrl] = React.useState("");
  const [validateOnly, setValidateOnly] = React.useState(false);
  const [skipDownload, setSkipDownload] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState(null);

  const valid = looksValid(url);
  const showUrlError = url.trim() !== "" && !valid;

  const handleOpenChange = (next) => {
    if (submitting) return;
    setOpen(next);
    if (!next) setResult(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setResult(null);
    const res = await submitOpenSanctionsLink({
      url,
      validate_only: validateOnly,
      skip_download: skipDownload,
    });
    setSubmitting(false);

    if (res?.status === "success") {
      const message =
        res.message ||
        (validateOnly ? "Link is valid" : "Refresh started. Records update in the background.");
      setResult({ type: "success", message });
      toast.success(message);
      if (!validateOnly) onSubmitted?.(res);
    } else if (res?.status === "conflict") {
      setResult({ type: "warning", message: res.message });
      toast.warning(res.message);
    } else {
      const message = res?.message || "Could not submit the link";
      setResult({ type: "error", message });
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <IconCloudDownload className="size-4" />
          Update OpenSanctions data
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Update OpenSanctions data</DialogTitle>
            <DialogDescription>
              Paste a targets.nested.json link. Only changed records are applied, in the
              background. Records removed upstream are marked delisted, never deleted.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="os-link">Dataset link</Label>
            <Input
              id="os-link"
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={URL_HINT}
              aria-invalid={showUrlError}
              aria-describedby="os-link-hint"
              className="text-sm"
            />
            <p
              id="os-link-hint"
              className={showUrlError ? "text-xs text-red-600" : "text-xs text-muted-foreground"}
            >
              {showUrlError
                ? "Use an https link that ends in targets.nested.json"
                : `Format: ${URL_HINT}`}
            </p>
          </div>

          <div className="space-y-3 rounded-md border bg-neutral-50 p-3">
            <div className="flex items-start gap-3">
              <Switch
                id="os-validate-only"
                checked={validateOnly}
                onCheckedChange={setValidateOnly}
                className="mt-0.5"
              />
              <Label htmlFor="os-validate-only" className="block cursor-pointer">
                <span className="text-sm font-medium">Validate only</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  Check the link without changing any records.
                </span>
              </Label>
            </div>
            <div className="flex items-start gap-3">
              <Switch
                id="os-skip-download"
                checked={skipDownload}
                onCheckedChange={setSkipDownload}
                className="mt-0.5"
              />
              <Label htmlFor="os-skip-download" className="block cursor-pointer">
                <span className="text-sm font-medium">Skip download</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  Reuse the file already downloaded on the server.
                </span>
              </Label>
            </div>
          </div>

          {result && (
            <p
              role="status"
              className={
                result.type === "success"
                  ? "rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                  : result.type === "warning"
                    ? "rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                    : "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              }
            >
              {result.message}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              {result?.type === "success" ? "Close" : "Cancel"}
            </Button>
            <Button type="submit" disabled={!valid || submitting}>
              {submitting && <IconLoader2 className="size-4 animate-spin" />}
              {validateOnly ? "Validate link" : "Start update"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
