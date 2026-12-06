import { z } from "zod";
import { Id, IsoDateTime, Phone } from "./common";
import { BusinessRole } from "./enums";

export const MemberStatus = z.enum(["active", "invited"]);
export type MemberStatus = z.infer<typeof MemberStatus>;

/** A person on a business's team, or an invitation that hasn't been accepted yet. */
export const Member = z.object({
  id: Id,
  /** Null until an invited person logs in for the first time. */
  userId: Id.nullable(),
  name: z.string().nullable(),
  phone: Phone,
  role: BusinessRole,
  status: MemberStatus,
  invitedAt: IsoDateTime,
  joinedAt: IsoDateTime.nullable(),
});
export type Member = z.infer<typeof Member>;

export const ListMembersResponse = z.object({ items: z.array(Member) });
export type ListMembersResponse = z.infer<typeof ListMembersResponse>;

/**
 * POST /businesses/:businessId/members — invite by phone; they get a WhatsApp message and join
 * when they log in with that number. Owners and admins only. Only an owner can invite an admin.
 */
export const InviteMemberBody = z.object({
  phone: Phone,
  role: BusinessRole.exclude(["owner"]),
});
export type InviteMemberBody = z.infer<typeof InviteMemberBody>;

/**
 * PATCH /businesses/:businessId/members/:memberId — change a role. Only owners can make or
 * unmake owners and admins. The last owner can't be demoted (422 last_owner).
 */
export const UpdateMemberBody = z.object({ role: BusinessRole });
export type UpdateMemberBody = z.infer<typeof UpdateMemberBody>;
