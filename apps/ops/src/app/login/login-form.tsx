"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { checkCode, checkTwoFactor, sendCode } from "./actions";

type Step = "phone" | "code" | "2fa";

export function LoginForm(props: {
  start: Step;
  next: string;
  demo: { otpCode: string } | null;
  notice: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(props.start);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(props.notice);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      if (step === "phone") {
        const r = await sendCode(phone);
        if (!r.ok) return setError(r.error);
        setCode("");
        setStep("code");
      } else if (step === "code") {
        const r = await checkCode(phone, code);
        if (!r.ok) return setError(r.error);
        setCode("");
        if (r.twoFactorDone) router.replace(props.next);
        else setStep("2fa");
      } else {
        const r = await checkTwoFactor(code);
        if (!r.ok) return setError(r.error);
        router.replace(props.next);
      }
    });
  };

  const copy = {
    phone: ["Log in to Ops", "Staff only. We'll send a code to your WhatsApp."],
    code: ["Enter the code", `We sent a 6-digit code to ${phone}.`],
    "2fa": ["Two-step check", "Enter the 6-digit code from your authenticator app."],
  }[step];

  return (
    <div className="login-card">
      <span className="wordmark">Wokka</span>
      <div>
        <h1>{copy[0]}</h1>
        <p className="desc">{copy[1]}</p>
      </div>
      <form onSubmit={submit} noValidate>
        {step === "phone" ? (
          <div className="field">
            <label htmlFor="phone">Phone number</label>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+233 24 123 4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              // biome-ignore lint/a11y/noAutofocus: the only field on a login screen
              autoFocus
            />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="code">{step === "code" ? "Login code" : "Authenticator code"}</label>
            <input
              key={step}
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="go"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              required
              // biome-ignore lint/a11y/noAutofocus: the only field on this step
              autoFocus
            />
          </div>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Checking…" : step === "phone" ? "Send code" : "Continue"}
        </button>
        {step === "code" && (
          <button type="button" className="linkish" onClick={() => setStep("phone")}>
            Use a different number
          </button>
        )}
      </form>
      {props.demo && (
        <p className="hint">
          <b>Demo mode.</b>{" "}
          {step === "2fa"
            ? "2FA is simulated: enter 123456."
            : `Any Ghana number works with code ${props.demo.otpCode}. The first login becomes super admin.`}
        </p>
      )}
    </div>
  );
}
