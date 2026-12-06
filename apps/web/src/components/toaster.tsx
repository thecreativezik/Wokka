"use client";

import { Toast, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import { AlertIcon, CheckIcon } from "./ui";

/** One toast stack for the whole app, at the top edge so it never covers the thumb zone. */
export function AppToaster() {
  return (
    <ToastRegion side="top" align="end" maxVisible={3}>
      {(state) => (
        <Toast>
          {state.type === "error" ? <AlertIcon size={18} /> : <CheckIcon size={18} />}
          <div>
            <ToastTitle />
            <ToastDescription />
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}
