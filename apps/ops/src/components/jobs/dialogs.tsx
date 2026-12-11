"use client";
import type { OpsJobDetail } from "@wokka/contracts";
import { useEffect } from "react";
import { useToast } from "../toast";
import type { PanelAction } from "./panel";

export type Dialog = { kind: PanelAction; jobId: string };

/** Placeholder until the dispatch endpoints land (next commit): says so instead of pretending. */
export function JobDialogs(props: {
  dialog: Dialog;
  detail: OpsJobDetail;
  onClose: () => void;
  onDone: (d: OpsJobDetail, message: string) => void;
}) {
  const toast = useToast();
  const { onClose } = props;
  useEffect(() => {
    toast("Job actions are being connected to the API next.", { tone: "bad" });
    onClose();
  }, [toast, onClose]);
  return null;
}
