"use client";

import { OTPInput, OTPInputGroup, OTPInputSlot } from "@ui-sdk/react/otp-input";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { requestCode, verifyCode } from "@/lib/actions";
import { maskPhone } from "@/lib/format";
import { Spinner } from "../ui";

/** Phone number, then a 6-digit code sent on WhatsApp. No passwords. */
export function LoginForm({ next, demoCode }: { next: string; demoCode: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [e164, setE164] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (step === "code") codeRef.current?.querySelector("input")?.focus();
  }, [step]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setPending(true);
    setError(null);
    const res = await requestCode(phone);
    setPending(false);
    if (!res.ok) {
      setError(res.fields?.phone ?? res.message);
      return;
    }
    setE164(res.data.phone);
    setWait(res.data.retryAfterSeconds);
    setCode("");
    setStep("code");
  }

  async function verify(value: string) {
    if (value.length !== 6 || pending) return;
    setPending(true);
    setError(null);
    const res = await verifyCode(e164, value);
    if (!res.ok) {
      setPending(false);
      setCode("");
      setError(res.message);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (step === "phone") {
    return (
      <form onSubmit={send} className="auth-form" noValidate>
        <div>
          <h1>Log in to your business</h1>
          <p className="sub">We'll send a code to your WhatsApp.</p>
        </div>
        <div className="field">
          <label className="label" htmlFor="phone">
            WhatsApp number
          </label>
          <input
            id="phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="send"
            placeholder="024 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "phone-err" : undefined}
          />
          {error ? (
            <p className="field-error" id="phone-err" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        {demoCode ? (
          <p className="demo-hint">
            Demo mode: any Ghana number works, and nothing is sent. The code is {demoCode}.
          </p>
        ) : null}
        <button
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={pending || !phone.trim()}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}
          Send code
        </button>
      </form>
    );
  }

  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        verify(code);
      }}
      noValidate
    >
      <div>
        <h1>Enter your code</h1>
        <p className="sub">We sent a 6-digit code to {maskPhone(e164)} on WhatsApp.</p>
      </div>
      <div className="field" ref={codeRef}>
        <span className="label" id="code-label">
          Login code
        </span>
        <OTPInput
          maxLength={6}
          pattern="digits"
          inputMode="numeric"
          value={code}
          onValueChange={(v) => setCode(v)}
          onValueCommit={(v) => verify(v)}
          disabled={pending}
          aria-labelledby="code-label"
          autoComplete="one-time-code"
        >
          <OTPInputGroup className="otp">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <OTPInputSlot key={i} index={i} />
            ))}
          </OTPInputGroup>
        </OTPInput>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {demoCode ? <p className="demo-hint">Demo mode: enter {demoCode}.</p> : null}
      <button
        type="submit"
        className="btn btn-primary btn-lg"
        disabled={pending || code.length !== 6}
        data-pending={pending || undefined}
      >
        {pending ? <Spinner /> : null}
        Log in
      </button>
      <div className="auth-row">
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => {
            setStep("phone");
            setError(null);
          }}
        >
          Use another number
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => send()}
          disabled={wait > 0 || pending}
        >
          {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
