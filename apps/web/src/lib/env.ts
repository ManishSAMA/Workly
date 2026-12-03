/**
 * Reads and validates the browser-visible NEXT_PUBLIC_* variables once, with Zod.
 * A missing or malformed value fails fast instead of producing broken URLs later.
 */
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_API_BASE: z.string().startsWith("/").default("/api/v1"),
  NEXT_PUBLIC_TILE_URL: z.string().default("https://tile.openstreetmap.org/{z}/{x}/{y}.png"),
  NEXT_PUBLIC_DEMO_MODE: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
});

// Next.js inlines NEXT_PUBLIC_* at build time only when written out literally like this.
export const env = schema.parse({
  NEXT_PUBLIC_API_BASE: process.env.NEXT_PUBLIC_API_BASE,
  NEXT_PUBLIC_TILE_URL: process.env.NEXT_PUBLIC_TILE_URL,
  NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
});
