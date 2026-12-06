"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { toast } from "@ui-sdk/react/toast";
import type { BusinessRole, Member } from "@wokka/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changeTeammate, inviteTeammate } from "@/lib/actions";
import { formatPhone } from "@/lib/format";
import { Head } from "../board/job-panel";
import { useShell } from "../shell/shell";
import { Avatar, PlusIcon, Spinner } from "../ui";

const ROLES: { value: BusinessRole; label: string; what: string }[] = [
  { value: "owner", label: "Owner", what: "Everything, including billing and removing people" },
  { value: "admin", label: "Admin", what: "Books, pays, manages sites and the team" },
  { value: "member", label: "Member", what: "Books visits and confirms them" },
];

/** Who can book and manage visits for this business. Invites go out on WhatsApp. */
export function TeamView({
  members,
  meId,
  myRole,
}: {
  members: Member[];
  meId: string;
  myRole: BusinessRole;
}) {
  const { business } = useShell();
  const canManage = myRole !== "member";
  return (
    <main className="shell-main">
      <div className="page-head">
        <div>
          <p className="eyebrow">{business.name}</p>
          <h1>Team</h1>
        </div>
        {canManage ? <InviteButton myRole={myRole} /> : null}
      </div>
      <section className="surface list" aria-label="Team members">
        {members.map((m) => (
          <div key={m.id} className="list-row member-row">
            <Avatar name={m.name} />
            <span className="what">
              <b>
                {m.name ?? formatPhone(m.phone)}
                {m.userId === meId ? <span className="you">You</span> : null}
              </b>
              <span>
                {m.status === "invited"
                  ? `Invited on WhatsApp · ${formatPhone(m.phone)}`
                  : formatPhone(m.phone)}
              </span>
            </span>
            <span className="status">
              {m.status === "invited" ? (
                <span className="badge t-amber">Invite sent</span>
              ) : (
                <span className="badge t-green">Active</span>
              )}
            </span>
            <span className="role">
              {canManage && m.userId !== meId && (myRole === "owner" || m.role === "member") ? (
                <MemberMenu member={m} myRole={myRole} />
              ) : (
                <span className="muted">{ROLES.find((r) => r.value === m.role)?.label}</span>
              )}
            </span>
          </div>
        ))}
      </section>
      <p className="note">
        Roles: {ROLES.map((r) => `${r.label}: ${r.what.toLowerCase()}.`).join(" ")}
      </p>
    </main>
  );
}

function InviteButton({ myRole }: { myRole: BusinessRole }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} presentation="auto">
      <PopoverTrigger className="btn btn-primary">
        <PlusIcon />
        Invite someone
      </PopoverTrigger>
      <PopoverContent
        className="pop"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={16}
      >
        {open ? <InviteForm myRole={myRole} close={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

function InviteForm({ myRole, close }: { myRole: BusinessRole; close: () => void }) {
  const router = useRouter();
  const { business } = useShell();
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await inviteTeammate(business.id, phone, role);
    setPending(false);
    if (!res.ok) {
      setError(res.fields?.phone ?? res.message);
      return;
    }
    toast.success("Invite sent on WhatsApp", {
      description: `They'll join ${business.name} when they log in.`,
    });
    close();
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <Head title="Invite someone" sub="We send them a WhatsApp message with a link to log in." />
      <div className="pop-body">
        <div className="field">
          <label className="label" htmlFor="invite-phone">
            Their WhatsApp number
          </label>
          <input
            id="invite-phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="024 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="field">
          <span className="label" id="invite-role">
            Role
          </span>
          <SegmentedControl
            className="seg"
            value={role}
            onValueChange={(v) => v && setRole(v as "admin" | "member")}
            aria-labelledby="invite-role"
          >
            <SegmentedControlIndicator />
            {ROLES.filter(
              (r) => r.value === "member" || (r.value === "admin" && myRole === "owner"),
            ).map((r) => (
              <SegmentedControlItem key={r.value} value={r.value}>
                {r.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <p className="hint">{ROLES.find((r) => r.value === role)?.what}.</p>
        </div>
      </div>
      <footer className="pop-foot">
        <button type="button" className="btn btn-quiet" onClick={close}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending || !phone.trim()}
          data-pending={pending || undefined}
        >
          {pending ? <Spinner /> : null}
          Send invite
        </button>
      </footer>
    </form>
  );
}

function MemberMenu({ member, myRole }: { member: Member; myRole: BusinessRole }) {
  const router = useRouter();
  const { business } = useShell();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply(change: { role: BusinessRole } | { remove: true }) {
    setPending(true);
    setError(null);
    const res = await changeTeammate(business.id, member.id, change);
    setPending(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    toast.success("remove" in change ? `${member.name ?? "They"} removed` : "Role updated");
    setOpen(false);
    router.refresh();
  }

  return (
    <Popover open={open} onOpenChange={setOpen} presentation="auto">
      <PopoverTrigger className="btn btn-quiet btn-sm">
        {ROLES.find((r) => r.value === member.role)?.label} ▾
      </PopoverTrigger>
      <PopoverContent
        className="pop me-pop"
        side="bottom"
        align="end"
        sideOffset={6}
        collisionPadding={12}
      >
        <div className="pop-body" style={{ gap: 4, padding: 8 }}>
          {ROLES.filter((r) => myRole === "owner" || r.value === "member").map((r) => (
            <button
              key={r.value}
              type="button"
              className="menu-item"
              aria-current={r.value === member.role ? "true" : undefined}
              disabled={pending}
              onClick={() => apply({ role: r.value })}
            >
              <span>{r.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="menu-item danger"
            disabled={pending}
            onClick={() => apply({ remove: true })}
          >
            {member.status === "invited" ? "Cancel invite" : "Remove from team"}
          </button>
          {error ? (
            <p className="field-error px-2.5 py-1" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
