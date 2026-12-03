/** Zod schemas for account forms. Client checks are for fast feedback; the server's 422 is final. */
import { z } from "zod";

/** Same rule as the API (identity/domain.py): letters (any script), spaces, . ' - ; 2–60 chars. */
export const displayNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u);
