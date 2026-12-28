import { z } from "zod";
const short = z.string().trim().min(1).max(64);
export const memberRecord = z
  .object({
    pet: short,
    when: z.iso.datetime({ local: true, precision: -1 }),
    zone: short,
    kind: z.enum(["visit", "test"]),
    food: z.string().trim().max(120),
    first: z.int().min(0).max(999).nullable(),
    last: z.int().min(0).max(999).nullable(),
    detail: z.string().trim().max(1200),
  })
  .strict()
  .refine((r) =>
    r.kind === "test"
      ? !!r.detail && r.first === null && r.last === null && !r.food
      : true,
  );
export type MemberRecord = z.infer<typeof memberRecord>;
export type SavedRecord = MemberRecord & { id: number; shared: boolean };
export type MemberView = {
  user: string;
  admin: boolean;
  digest: string;
  items: SavedRecord[];
  samples: SavedRecord[];
};
export const credentials = z
  .object({
    user: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{3,32}$/)
      .transform((s) => s.toLowerCase()),
    password: z.string().min(12).max(128),
  })
  .strict();
