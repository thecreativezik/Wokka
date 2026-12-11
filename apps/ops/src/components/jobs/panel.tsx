"use client";
import type { OpsJobDetail, OpsJobListItem } from "@wokka/contracts";
import { dayLong, duration, ghs, time, when } from "@/lib/format";
import { Icon, MoreIcon } from "../icons";
import { Avatar, Flags, Simulated, StatusBadge } from "../ui";
import { Timeline } from "./timeline";

export type PanelAction =
  | "assign"
  | "reassign"
  | "standby"
  | "cancel"
  | "refund"
  | "note"
  | "adjust_price";

function KV({
  label,
  children,
  sub,
}: {
  label: string;
  children: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children}
        {sub ? <span className="s">{sub}</span> : null}
      </dd>
    </div>
  );
}

function Actions({
  d,
  onAction,
  menuOpen,
  onMenu,
}: {
  d: OpsJobDetail;
  onAction: (a: PanelAction) => void;
  menuOpen: boolean;
  onMenu: (el: HTMLElement) => void;
}) {
  const can = d.can;
  const btn = (key: PanelAction, label: string, cls: string) => {
    const c = can[key] ?? { allowed: false, reason: "Not available." };
    return (
      <button
        type="button"
        className={`btn btn-sm ${cls}`}
        aria-disabled={!c.allowed}
        title={c.allowed ? undefined : c.reason}
        onClick={() => onAction(key)}
      >
        {label}
      </button>
    );
  };
  return (
    <div className="ip-acts">
      {can.assign?.allowed
        ? btn("assign", "Assign tasker", "btn-primary")
        : can.reassign?.allowed
          ? btn("reassign", "Reassign", "btn-ghost")
          : null}
      {btn("refund", "Refund", "btn-ghost")}
      {btn("note", "Add note", "btn-ghost")}
      <button
        type="button"
        className="btn btn-sm btn-ghost ip-more"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(e) => onMenu(e.currentTarget)}
      >
        <MoreIcon />
      </button>
    </div>
  );
}

export function Panel(props: {
  job: OpsJobListItem;
  detail: OpsJobDetail | null;
  error: string | null;
  canPrev: boolean;
  canNext: boolean;
  drawer: boolean;
  entering: boolean;
  menuOpen: boolean;
  onStep: (dir: 1 | -1) => void;
  onClose: () => void;
  onAction: (a: PanelAction) => void;
  onMenu: (el: HTMLElement) => void;
}) {
  const { job, detail: d } = props;
  const h = d?.header;
  const enter = props.entering ? " enter" : "";
  return (
    <>
      {props.drawer && (
        <button
          type="button"
          className={`ip-scrim${enter}`}
          aria-label="Close panel"
          onClick={props.onClose}
        />
      )}
      <aside className={`ip${enter}`} aria-label={`Job ${job.ref}`}>
        <div className="ip-bar">
          <span className="ip-ref">{job.ref}</span>
          <StatusBadge status={h?.status ?? job.status} />
          {job.simulated && <Simulated quiet />}
          <span className="ip-nav">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous job"
              title="Previous job (K)"
              disabled={!props.canPrev}
              onClick={() => props.onStep(-1)}
            >
              <Icon name="up" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next job"
              title="Next job (J)"
              disabled={!props.canNext}
              onClick={() => props.onStep(1)}
            >
              <Icon name="down" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close panel"
              title="Close (Esc)"
              onClick={props.onClose}
            >
              <Icon name="x" />
            </button>
          </span>
        </div>
        <div className="ip-body">
          <header className="ip-head">
            <h2>{job.site.name}</h2>
            <p>
              {job.category.name} · {job.zone.name} · {when(job.scheduledStart)}
            </p>
            {(h?.flags ?? job.flags).length > 0 && (
              <p className="ip-flags">
                <Flags flags={h?.flags ?? job.flags} />
              </p>
            )}
            {d && (
              <Actions
                d={d}
                onAction={props.onAction}
                menuOpen={props.menuOpen}
                onMenu={props.onMenu}
              />
            )}
          </header>
          {props.error ? (
            <section className="ip-sec">
              <p className="muted">{props.error}</p>
            </section>
          ) : !d || !h ? (
            <section className="ip-sec ip-loading" aria-busy="true">
              <span />
              <span />
              <span />
            </section>
          ) : (
            <>
              <section className="ip-sec" aria-label="People">
                <h3>People</h3>
                <dl className="ip-kv">
                  <KV
                    label="Customer"
                    sub={
                      [h.customer.business && h.customer.name, h.customer.phone]
                        .filter(Boolean)
                        .join(" · ") || undefined
                    }
                  >
                    <b>{h.customer.business?.name ?? h.customer.name ?? "Unnamed"}</b>
                  </KV>
                  <KV label="Tasker">
                    {h.tasker ? (
                      <span className="ip-person">
                        <Avatar name={h.tasker.name} />
                        <span>
                          <b>{h.tasker.name}</b>
                          <span className="s">
                            {h.tasker.rating ? `★ ${h.tasker.rating.toFixed(1)} · ` : ""}
                            {h.tasker.completedJobs} jobs · level {h.tasker.accessLevel}
                          </span>
                        </span>
                      </span>
                    ) : (
                      <span className="warn">Not assigned yet</span>
                    )}
                  </KV>
                </dl>
              </section>
              <section className="ip-sec" aria-label="Visit">
                <h3>Visit</h3>
                <dl className="ip-kv">
                  <KV
                    label="Where"
                    sub={[
                      h.site.address && !h.site.address.startsWith(h.site.name)
                        ? h.site.address
                        : null,
                      h.site.landmark,
                      h.site.zone.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    {h.site.name}
                  </KV>
                  <KV label="When">{`${dayLong(h.schedule.start)}, ${time(h.schedule.start)}`}</KV>
                  <KV
                    label="On site"
                    sub={
                      h.schedule.checkInAt && h.schedule.completedAt
                        ? duration(h.schedule.checkInAt, h.schedule.completedAt)
                        : undefined
                    }
                  >
                    {h.schedule.checkInAt ? (
                      <span className="num">
                        {time(h.schedule.checkInAt)} →{" "}
                        {h.schedule.completedAt ? time(h.schedule.completedAt) : "now"}
                      </span>
                    ) : (
                      <span className="faint">Not started</span>
                    )}
                  </KV>
                  {h.site.accessNotes && <KV label="Access">{h.site.accessNotes}</KV>}
                  {h.customerNotes && <KV label="Note">{h.customerNotes}</KV>}
                </dl>
              </section>
              <section className="ip-sec" aria-label="Price">
                <h3>Price</h3>
                <div className="ip-money">
                  {h.lines.map((l) => (
                    <div className="ln" key={l.rateItemId}>
                      <span>
                        {l.description}
                        <span className="q">× {l.quantity}</span>
                      </span>
                      <span className="num">{ghs(l.total)}</span>
                    </div>
                  ))}
                  <div className="ln tot">
                    <span>Total</span>
                    <span className="num">{ghs(h.money.price)}</span>
                  </div>
                </div>
                <div className="ip-split">
                  <div>
                    <span>Paid</span>
                    <b className="num">{ghs(h.money.paid)}</b>
                  </div>
                  {h.money.refunded.amount ? (
                    <div className="bad">
                      <span>Refunded</span>
                      <b className="num">− {ghs(h.money.refunded)}</b>
                    </div>
                  ) : (
                    <div>
                      <span>Commission</span>
                      <b className="num">{ghs(h.money.commission)}</b>
                    </div>
                  )}
                  <div>
                    <span>Tasker gets</span>
                    <b className="num">{ghs(h.money.taskerPayout)}</b>
                  </div>
                </div>
              </section>
              <Timeline items={d.timeline} />
            </>
          )}
        </div>
      </aside>
    </>
  );
}
