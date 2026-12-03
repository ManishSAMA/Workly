/** Zod schemas for auth forms. Client checks are for fast feedback; the server's 422 is final. */
import { z } from "zod";

/** Indian mobile number: 10 digits starting 6–9, entered without +91. */
export const phoneSchema = z.object({
  phone: z.string().trim().regex(/^[6-9]\d{9}$/),
});

export type PhoneForm = z.infer<typeof phoneSchema>;
