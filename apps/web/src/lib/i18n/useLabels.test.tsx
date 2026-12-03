import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import hi from "../../../messages/hi.json";
import { ApiError } from "@/lib/api/errors";
import { useLabels } from "./useLabels";

const wrap = (locale: "en" | "hi") =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : hi} timeZone="Asia/Kolkata">
        {children}
      </NextIntlClientProvider>
    );
  };

describe("useLabels", () => {
  it("translates known codes and falls back to a readable form for new ones", () => {
    const { result } = renderHook(() => useLabels(), { wrapper: wrap("hi") });
    expect(result.current.status("OPEN")).toBe("खुला");
    expect(result.current.status("BRAND_NEW_STATE")).toBe("Brand new state");
    expect(result.current.pay(80000, "DAY")).toContain("/ दिन");
  });

  it("maps API errors by code and other failures to the network text", () => {
    const { result } = renderHook(() => useLabels(), { wrapper: wrap("en") });
    expect(result.current.error(new ApiError(409, "OFFER_NOT_OPEN", "x"))).toBe(en.errors.OFFER_NOT_OPEN);
    expect(result.current.error(new ApiError(418, "TEAPOT", "x"))).toBe("Teapot (418)");
    expect(result.current.error(new TypeError("fetch failed"))).toBe(en.errors.network);
  });

  it("formats the time left", () => {
    const { result } = renderHook(() => useLabels(), { wrapper: wrap("en") });
    const now = Date.parse("2026-12-03T10:00:00Z");
    expect(result.current.timeLeft("2026-12-03T10:09:00Z", now)).toBe("9 min");
    expect(result.current.timeLeft("2026-12-03T09:59:00Z", now)).toBe("expired");
  });
});
