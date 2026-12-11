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
import { loadSampleBusiness, setUpBusiness } from "@/lib/actions";
import { ChevronDown, ChevronLeft, Spinner } from "../ui";

type Step = "you" | "business" | "site";

/**
 * Sign-up after the first login: who you are, your business, then the first place we clean.
 * Steps already answered (your name, an existing business) are skipped.
 */
export function OnboardingForm({
  zones,
  business,
  fullName,
  demo,
}: {
  zones: Zone[];
  business: BusinessSummary | null;
  fullName: string | null;
  demo: boolean;
}) {
  const router = useRouter();
  const steps: Step[] = [
    ...(fullName ? [] : (["you"] as Step[])),
    ...(business ? [] : (["business"] as Step[])),
    "site",
  ];
  const [at, setAt] = useState(0);
  const step = steps[at] as Step;
  const [name, setName] = useState(fullName ?? "");
  const [businessName, setBusinessName] = useState("");
  const [site, setSite] = useState({ name: "", addressText: "", landmark: "", accessNotes: "" });
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "sample" | null>(null);

  function next(e: React.FormEvent) {
    e.preventDefault();
    const missing: Record<string, string> = {};
    if (step === "you" && !name.trim()) missing.name = "Tell us your name.";
    if (step === "business" && !businessName.trim())
      missing.businessName = "Enter your business name.";
    if (step === "site") {
      if (!site.name.trim()) missing.siteName = "Give this site a name your team will recognise.";
      if (!zoneId) missing.zoneId = "Choose the area this site is in.";
    }
    setFields(missing);
    if (Object.keys(missing).length) return;
    if (at < steps.length - 1) {
      setAt(at + 1);
      return;
    }
    void finish();
  }

  async function finish() {
    setPending("save");
    setError(null);
    const res = await setUpBusiness({
      businessId: business?.id,
      businessName: businessName.trim(),
      fullName: fullName ? undefined : name.trim(),
      siteName: site.name.trim(),
      zoneId: zoneId as string,
      addressText: site.addressText.trim() || undefined,
      landmark: site.landmark.trim() || undefined,
      accessNotes: site.accessNotes.trim() || undefined,
    });
    if (!res.ok) {
      setPending(null);
      // Ops can pause new sign-ups from the console's kill switches.
      setError(
        res.code === "signups_paused"
          ? "New sign-ups are paused for now. Please try again later."
          : res.message,
      );
      return;
    }
    router.replace(`/b/${res.data.businessId}`);
  }

  async function sample() {
    setPending("sample");
    setError(null);
    const res = await loadSampleBusiness();
    if (!res.ok) {
      setPending(null);
      setError(res.message);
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
    <form className="auth-form" onSubmit={next} noValidate>
      {steps.length > 1 ? (
        <div
          className="ob-progress"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={at + 1}
          aria-valuetext={`Step ${at + 1} of ${steps.length}`}
        >
          {steps.map((s, i) => (
            <span key={s} data-done={i < at || undefined} data-now={i === at || undefined} />
          ))}
        </div>
      ) : null}

      <div key={step} className="ob-step">
        {step === "you" ? (
          <>
            <div>
              <h1>Welcome to Wokka</h1>
              <p className="sub">
                Book vetted cleaners and laundry for your business, at fixed prices, with live
                progress on every visit.
              </p>
            </div>
            <div className="field">
              <label className="label" htmlFor="ob-name">
                What's your name?
              </label>
              <input
                id="ob-name"
                className="input"
                autoComplete="name"
                placeholder="Akosua Darko"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={fields.name ? true : undefined}
                aria-describedby={fields.name ? "name-err" : undefined}
              />
              {err("name")}
            </div>
          </>
        ) : step === "business" ? (
          <>
            <div>
              <h1>Your business</h1>
              <p className="sub">
                The name your team and taskers will see on bookings and receipts.
              </p>
            </div>
            <div className="field">
              <label className="label" htmlFor="ob-business">
                Business name
              </label>
              <input
                id="ob-business"
                className="input"
                autoComplete="organization"
                placeholder="Osu Loft Stays"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                aria-invalid={fields.businessName ? true : undefined}
                aria-describedby={fields.businessName ? "businessName-err" : undefined}
              />
              {err("businessName")}
            </div>
          </>
        ) : (
          <>
            <div>
              <h1>{business ? `Add a site to ${business.name}` : "Your first site"}</h1>
              <p className="sub">
                A site is a place we clean: an apartment, office or shop. You can add more later.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="field">
                <label className="label" htmlFor="ob-site">
                  Site name
                </label>
                <input
                  id="ob-site"
                  className="input"
                  placeholder="Palm Court 2B"
                  value={site.name}
                  onChange={(e) => setSite({ ...site, name: e.target.value })}
                  aria-invalid={fields.siteName ? true : undefined}
                  aria-describedby={fields.siteName ? "siteName-err" : undefined}
                />
                {err("siteName")}
              </div>
              <div className="field">
                <span className="label" id="ob-zone">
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
                    aria-labelledby="ob-zone"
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
                <label className="label" htmlFor="ob-address">
                  Address
                </label>
                <input
                  id="ob-address"
                  className="input"
                  autoComplete="street-address"
                  placeholder="12 Mensah Wood St, East Legon"
                  value={site.addressText}
                  onChange={(e) => setSite({ ...site, addressText: e.target.value })}
                />
              </div>
              <div className="field sm:col-span-2">
                <label className="label" htmlFor="ob-landmark">
                  Landmark
                </label>
                <input
                  id="ob-landmark"
                  className="input"
                  placeholder="Opposite the A&C Mall car park"
                  value={site.landmark}
                  onChange={(e) => setSite({ ...site, landmark: e.target.value })}
                />
                <p className="hint">Helps taskers find you on the first visit.</p>
              </div>
              <div className="field sm:col-span-2">
                <label className="label" htmlFor="ob-access">
                  Access notes
                </label>
                <textarea
                  id="ob-access"
                  className="input"
                  placeholder="Key is with the security man at the gate."
                  value={site.accessNotes}
                  onChange={(e) => setSite({ ...site, accessNotes: e.target.value })}
                />
                <p className="hint">Only the assigned tasker sees these.</p>
              </div>
            </div>
          </>
        )}
      </div>

      {error ? (
        <div className="callout bad" role="alert">
          <p>{error}</p>
        </div>
      ) : null}

      <div className="ob-actions">
        {at > 0 ? (
          <button
            type="button"
            className="btn btn-quiet btn-lg"
            onClick={() => setAt(at - 1)}
            disabled={pending !== null}
          >
            <ChevronLeft />
            Back
          </button>
        ) : null}
        <button
          type="submit"
          className="btn btn-primary btn-lg grow"
          disabled={pending !== null}
          data-pending={pending === "save" || undefined}
        >
          {pending === "save" ? <Spinner /> : null}
          {at < steps.length - 1 ? "Continue" : business ? "Add site" : "Finish setting up"}
        </button>
      </div>

      {demo && !business ? (
        <div className="demo-box">
          <p className="t">Demo mode</p>
          <p className="s">
            Skip setup and explore a sample business with four sites and a week of visits in every
            state.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={sample}
              disabled={pending !== null}
              data-pending={pending === "sample" || undefined}
            >
              {pending === "sample" ? <Spinner dark /> : null}
              Explore with sample data
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
