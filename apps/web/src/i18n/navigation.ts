/**
 * Locale-aware navigation helpers. Use these instead of next/link and next/navigation,
 * so links keep the current /en or /hi prefix automatically.
 */
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
