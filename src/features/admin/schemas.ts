import { z } from "zod";

export const inviteMemberSchema = z
  .object({
    email: z.string().trim().email().max(254),
    fullName: z.string().trim().max(120).optional(),
  })
  .strict();

export const memberAccountStatusSchema = z
  .object({
    userId: z.string().uuid(),
    accountStatus: z.enum(["active", "disabled"]),
  })
  .strict();

export const managedUserSchema = z.object({
  userId: z.string().uuid(),
  email: z.string(),
  fullName: z.string(),
  role: z.enum(["admin", "member"]),
  accountStatus: z.enum(["invited", "active", "disabled"]),
  createdAt: z.string(),
});

export const managedUsersResponseSchema = z.object({
  users: z.array(managedUserSchema),
});

export type ManagedUser = z.infer<typeof managedUserSchema>;
