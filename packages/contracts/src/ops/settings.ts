import { z } from "zod";
import { IsoDateTime } from "../common";
import { mutationOf, reasonOf, StaffRef } from "./common";

export const SettingKind = z.enum(["setting", "switch"]);

/** A tunable number or a kill switch. `placeholder` stays true until someone decides it. */
export const Setting = z.object({
  key: z.string(),
  kind: SettingKind,
  label: z.string(),
  description: z.string().nullable(),
  unit: z.string().nullable(),
  value: z.unknown(),
  version: z.number().int().positive(),
  placeholder: z.boolean(),
  updatedAt: IsoDateTime,
  updatedBy: StaffRef.nullable(),
});
export type Setting = z.infer<typeof Setting>;

export const ListSettingsResponse = z.object({ items: z.array(Setting), total: z.number().int() });
export type ListSettingsResponse = z.infer<typeof ListSettingsResponse>;

export const SettingReasonCode = z.enum([
  "decided",
  "experiment",
  "correction",
  "incident",
  "other",
]);

/**
 * POST /ops/settings/:key — new version of a setting. `value` is checked against the key's rule
 * (whole numbers in range for numbers). `expectedVersion` stops two people overwriting each
 * other: 409 version_conflict if it moved.
 */
export const UpdateSettingBody = z.object({
  value: z.unknown(),
  expectedVersion: z.number().int().positive(),
  reason: reasonOf(SettingReasonCode),
});
export type UpdateSettingBody = z.infer<typeof UpdateSettingBody>;

export const SettingMutation = mutationOf(Setting);
export type SettingMutation = z.infer<typeof SettingMutation>;

/**
 * A kill switch as the Controls page shows it. `enforced` says whether anything obeys it yet;
 * `effect` explains what flipping it does today.
 */
export const Control = Setting.extend({
  enforced: z.boolean(),
  effect: z.string(),
  /** Capability needed to flip it. */
  capability: z.string(),
});
export type Control = z.infer<typeof Control>;

export const ListControlsResponse = z.object({
  items: z.array(Control),
  total: z.number().int(),
  demoMode: z.boolean(),
});
export type ListControlsResponse = z.infer<typeof ListControlsResponse>;

export const ControlReasonCode = z.enum(["incident", "maintenance", "capacity", "test", "other"]);

/** POST /ops/controls/:key */
export const UpdateControlBody = z.object({
  value: z.unknown(),
  expectedVersion: z.number().int().positive(),
  reason: reasonOf(ControlReasonCode),
});
export type UpdateControlBody = z.infer<typeof UpdateControlBody>;

export const ControlMutation = mutationOf(Control);
export type ControlMutation = z.infer<typeof ControlMutation>;
