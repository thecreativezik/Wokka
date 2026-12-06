"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import type { BusinessSummary, Zone } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { setUpBusiness } from "@/lib/actions";
import { ChevronDown, Spinner } from "../ui";

/** Business name and the first site, in one short form. Sites need a zone before they can be booked. */
export function OnboardingForm({
  zones,
  business,
  fullName,
}: {
  zones: Zone[];
  business: BusinessSummary | null;
  fullName: string | null;
}) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const missing: Record<string, string> = {};
    if (!business && !v("businessName")) missing.businessName = "Enter your business name.";
    if (!v("siteName")) missing.siteName = "Give this site a name your team will recognise.";
    if (!zoneId) missing.zoneId = "Choose the area this site is in.";
    setFields(missing);
    if (Object.keys(missing).length) return;

    setPending(true);
    setError(null);
    const res = await setUpBusiness({
      businessId: business?.id,
      businessName: v("businessName"),
      fullName: v("fullName") || undefined,
      siteName: v("siteName"),
      zoneId: zoneId as string,
      addressText: v("addressText") || undefined,
      landmark: v("landmark") || undefined,
    });
    if (!res.ok) {
      setPending(false);
      setError(res.message);
      if (res.fields)
        setFields(
          Object.fromEntries(
            Object.entries(res.fields).map(([k, m]) => [k.replace(/^.*\./, ""), m]),
          ),
        );
      return;
    }
    router.replace(`/b/${res.data.businessId}`);
  }

  const err = (k: string) =>
    fields[k] ? (
      <p className="field-error" id={`${k}-err`} role="alert">
        {fields[k]}
      </p>
    ) : null;

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <div>
        <h1>{business ? `Add a site to ${business.name}` : "Set up your business"}</h1>
        <p className="sub">
          A site is a place we clean: an apartment, office or shop. You can add more later.
        </p>
      </div>

      {!business ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field">
            <label className="label" htmlFor="businessName">
              Business name
            </label>
            <input
              id="businessName"
              name="businessName"
              className="input"
              placeholder="Osu Loft Stays"
              autoComplete="organization"
              aria-invalid={fields.businessName ? true : undefined}
              aria-describedby={fields.businessName ? "businessName-err" : undefined}
            />
            {err("businessName")}
          </div>
          {!fullName ? (
            <div className="field">
              <label className="label" htmlFor="fullName">
                Your name
              </label>
              <input
                id="fullName"
                name="fullName"
                className="input"
                placeholder="Akosua Darko"
                autoComplete="name"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">First site</legend>
        <div className="field">
          <label className="label" htmlFor="siteName">
            Site name
          </label>
          <input
            id="siteName"
            name="siteName"
            className="input"
            placeholder="Palm Court 2B"
            aria-invalid={fields.siteName ? true : undefined}
            aria-describedby={fields.siteName ? "siteName-err" : undefined}
          />
          {err("siteName")}
        </div>
        <div className="field">
          <span className="label" id="zone-label">
            Area
          </span>
          <Select
            items={zones.map((z) => ({ value: z.id, label: z.name }))}
            value={zoneId}
            onValueChange={(v) => setZoneId(typeof v === "string" ? v : null)}
            placeholder="Choose an area"
            presentation="auto"
          >
            <SelectTrigger
              className="select-trigger"
              aria-labelledby="zone-label"
              aria-invalid={fields.zoneId ? true : undefined}
            >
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
          {err("zoneId") ?? <p className="hint">We're starting in these areas of Accra.</p>}
        </div>
        <div className="field sm:col-span-2">
          <label className="label" htmlFor="addressText">
            Address
          </label>
          <input
            id="addressText"
            name="addressText"
            className="input"
            placeholder="12 Mensah Wood St, East Legon"
            autoComplete="street-address"
          />
        </div>
        <div className="field sm:col-span-2">
          <label className="label" htmlFor="landmark">
            Landmark
          </label>
          <input
            id="landmark"
            name="landmark"
            className="input"
            placeholder="Opposite the A&C Mall car park"
          />
          <p className="hint">Helps taskers find you on the first visit.</p>
        </div>
      </fieldset>

      {error ? (
        <div className="callout bad" role="alert">
          <p>{error}</p>
        </div>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary btn-lg"
        disabled={pending}
        data-pending={pending || undefined}
      >
        {pending ? <Spinner /> : null}
        {business ? "Add site" : "Continue"}
      </button>
    </form>
  );
}
