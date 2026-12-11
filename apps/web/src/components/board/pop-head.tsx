"use client";

import { PopoverClose, PopoverTitle } from "@ui-sdk/react/popover";
import { XIcon } from "../ui";

/** The header of a popover panel: an optional kicker, the title, a sub line and a close button. */
export function Head({
  kicker,
  title,
  sub,
}: {
  kicker?: string;
  title: string;
  sub?: string;
  onClose?: () => void;
}) {
  return (
    <header className="pop-head">
      <div className="min-w-0">
        {kicker ? <p className="pop-k">{kicker}</p> : null}
        <PopoverTitle>{title}</PopoverTitle>
        {sub ? <p className="s">{sub}</p> : null}
      </div>
      <PopoverClose className="icon-btn" aria-label="Close">
        <XIcon />
      </PopoverClose>
    </header>
  );
}
