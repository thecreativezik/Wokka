"use client";

import { DialogTrigger } from "@ui-sdk/react/dialog";

import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { toast } from "@ui-sdk/react/toast";
import type { Site, Zone } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveSite } from "@/lib/actions";
import { Head } from "../board/job-panel";
import { useShell } from "../shell/shell";
import { ChevronDown, PlusIcon, Spinner } from "../ui";

/** The places Wokka cleans for this business. A site needs an area (zone) before it can be booked. */
export function SitesView({
  zones,
  upcoming,
}: {
  zones: Zone[];
  upcoming: Record<string, number>;
}) {
  const { business, sites, bookPop } = useShell();
  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{business.name}</p>
          <h1>Sites</h1>
        </div>
        <SiteEditor zones={zones} site={null}>
          <PlusIcon />
          Add a site
        </SiteEditor>
      </div>
      <section className="cards" aria-label="Sites">
        {sites.map((s) => (
          <article key={s.id} className="surface card">
            <div className="card-top">
              <div className="min-w-0">
                <h2>{s.name}</h2>
                <p className={s.zone ? "muted" : "pending"}>
                  {s.zone ? s.zone.name : "Area pending: Wokka is checking where this is"}
                </p>
              </div>
              <SiteEditor zones={zones} site={s} quiet>
                Edit
              </SiteEditor>
            </div>
            <dl className="facts">
              <div>
                <dt>Address</dt>
                <dd>{s.addressText ?? "Not added"}</dd>
              </div>
              <div>
                <dt>Landmark</dt>
                <dd>{s.landmark ?? "Not added"}</dd>
              </div>
              <div>
                <dt>Access notes</dt>
                <dd>{s.accessNotes ?? "None. Add gate codes or who has the key."}</dd>
              </div>
            </dl>
            <div className="card-foot">
              <span className="muted">
                {upcoming[s.id]
                  ? `${upcoming[s.id]} upcoming visit${upcoming[s.id] === 1 ? "" : "s"}`
                  : "No upcoming visits"}
              </span>
              {s.zone ? (
                <DialogTrigger
                  controller={bookPop}
                  payload={{ siteId: s.id }}
                  className="btn btn-ghost btn-sm"
                >
                  Book this site
                </DialogTrigger>
              ) : null}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

function SiteEditor({
  zones,
  site,
  quiet,
  children,
}: {
  zones: Zone[];
  site: Site | null;
  quiet?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} presentation="auto">
      <PopoverTrigger className={quiet ? "btn btn-quiet btn-sm" : "btn btn-primary"}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        className="pop"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={16}
      >
        {open ? <SiteForm zones={zones} site={site} close={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

function SiteForm({ zones, site, close }: { zones: Zone[]; site: Site | null; close: () => void }) {
  const router = useRouter();
  const { business } = useShell();
  const [zoneId, setZoneId] = useState<string | null>(site?.zone?.id ?? null);
  const [pending, setPending] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    if (!v("name")) {
      setFields({ name: "Give this site a name your team will recognise." });
      return;
    }
    if (!zoneId) {
      setFields({ zoneId: "Choose the area this site is in." });
      return;
    }
    setPending(true);
    setError(null);
    const res = await saveSite(business.id, site?.id ?? null, {
      name: v("name"),
      zoneId,
      addressText: v("addressText") || undefined,
      landmark: v("landmark") || undefined,
      accessNotes: v("accessNotes") || undefined,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.message);
      if (res.fields) setFields(res.fields);
      return;
    }
    toast.success(site ? "Site updated" : `${res.data.name} added`);
    close();
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <Head
        title={site ? `Edit ${site.name}` : "Add a site"}
        sub="A place we clean: an apartment, office or shop."
      />
      <div className="pop-body">
        <div className="field">
          <label className="label" htmlFor="site-name">
            Site name
          </label>
          <input
            id="site-name"
            name="name"
            className="input"
            defaultValue={site?.name}
            placeholder="Palm Court 2B"
            aria-invalid={fields.name ? true : undefined}
          />
          {fields.name ? <p className="field-error">{fields.name}</p> : null}
        </div>
        <div className="field">
          <span className="label" id="site-zone">
            Area
          </span>
          <Select
            items={zones.map((z) => ({ value: z.id, label: z.name }))}
            value={zoneId}
            onValueChange={(v) => setZoneId(typeof v === "string" ? v : null)}
            placeholder="Choose an area"
            presentation="auto"
          >
            <SelectTrigger className="select-trigger" aria-labelledby="site-zone">
              <SelectValue />
              <ChevronDown />
            </SelectTrigger>
            <SelectContent className="select-content">
              {zones.map((z) => (
                <SelectItem key={z.id} value={z.id} className="select-item">
                  {z.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fields.zoneId ? <p className="field-error">{fields.zoneId}</p> : null}
        </div>
        <div className="field">
          <label className="label" htmlFor="site-address">
            Address
          </label>
          <input
            id="site-address"
            name="addressText"
            className="input"
            defaultValue={site?.addressText ?? ""}
            placeholder="12 Mensah Wood St, East Legon"
            autoComplete="street-address"
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="site-landmark">
            Landmark
          </label>
          <input
            id="site-landmark"
            name="landmark"
            className="input"
            defaultValue={site?.landmark ?? ""}
            placeholder="Opposite the A&C Mall car park"
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="site-access">
            Access notes
          </label>
          <textarea
            id="site-access"
            name="accessNotes"
            className="input"
            defaultValue={site?.accessNotes ?? ""}
            placeholder="Key is with the security man at the gate. Gate code 4471."
          />
          <p className="hint">Only the assigned tasker sees these.</p>
        </div>
        {error ? (
          <div className="callout bad" role="alert">
            <p>{error}</p>
          </div>
        ) : null}
      </div>
      <footer className="pop-foot">
        <button type="button" className="btn btn-quiet" onClick={close}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}
          {site ? "Save changes" : "Add site"}
        </button>
      </footer>
    </form>
  );
}
