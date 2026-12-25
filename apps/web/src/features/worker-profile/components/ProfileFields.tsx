"use client";
/**
 * The worker profile form, in three parts, shared by the set-up steps (/worker/onboarding) and the
 * profile page. `useProfileForm` loads the saved profile once and never overwrites what the user
 * is typing; saving keeps the trades, radius and wages this form does not show.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { LatLng } from "@/components/map";
import { areaOf } from "@/components/map/area";
import { LocationPicker } from "@/components/map/LocationPicker";
import { ChipSelect } from "@/components/ui/ChipSelect";
import { Input } from "@/components/ui/Input";
import { PhotoField } from "@/components/ui/PhotoField";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

/** Form values from a saved profile, or empty ones for a new worker. */
function valuesOf(p: Row | null, name: string) {
  const main = p?.trades?.[0];
  return {
    name: (p?.display_name ?? name) as string,
    bio: (p?.bio ?? "") as string,
    photoId: (p?.photo_media_id ?? null) as string | null,
    trade: (main?.trade_code ?? "") as string,
    years: String(main?.experience_years ?? 1),
    wage: main?.expected_daily_paise ? String(main.expected_daily_paise / 100) : "",
    negotiable: Boolean(main?.wage_negotiable ?? true),
    skills: (p?.skills ?? []).map((s: Row) => s.code) as string[],
    locality: (p?.locality_id ?? "") as string,
    radius: String(p?.service_radius_km ?? 10),
    point: null as LatLng | null,
  };
}
export type ProfileValues = ReturnType<typeof valuesOf>;

export function useProfileForm(saved: Row | null, name = "") {
  const qc = useQueryClient();
  const [v, setV] = useState(() => valuesOf(saved, name));
  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades, staleTime: Infinity });
  const localities = useQuery({ queryKey: ["localities"], queryFn: api.localities, staleTime: Infinity });
  // Until the user picks, the first choice of each list counts as chosen, exactly as the box shows it.
  const trade = v.trade || trades.data?.items[0]?.code || "";
  const locality = v.locality || localities.data?.items[0]?.id || "";
  const skillList = useQuery({ queryKey: ["skills", trade], queryFn: () => api.skills(trade), enabled: Boolean(trade), staleTime: Infinity });
  const set = (change: Partial<ProfileValues>) => setV((x) => ({ ...x, ...change }));

  const save = useMutation({
    mutationFn: () => {
      const old: Row[] = saved?.trades ?? [];
      const before = old.find((x) => x.trade_code === trade);
      // Skills of the other trades are not on this form: keep them.
      const otherSkills = (saved?.skills ?? []).filter((s: Row) => s.trade_code !== trade && old.some((x) => x.trade_code === s.trade_code && !x.is_primary)).map((s: Row) => s.code);
      const known = new Set((skillList.data?.items ?? []).map((s) => s.code));
      return api.saveWorkerProfile({
        display_name: v.name.trim(),
        bio: v.bio.trim() || null,
        locality_id: locality,
        service_radius_km: Number(v.radius),
        ...(v.point ?? {}),
        photo_media_id: v.photoId,
        preferences: saved?.preferences ?? {},
        skills: [...new Set([...v.skills.filter((s) => known.has(s)), ...otherSkills])],
        trades: [
          {
            trade_code: trade,
            is_primary: true,
            experience_years: Number(v.years) || 0,
            skill_level: before?.skill_level ?? null,
            expected_hourly_paise: before?.expected_hourly_paise ?? null,
            expected_daily_paise: v.wage ? Math.round(Number(v.wage) * 100) : null,
            expected_monthly_paise: before?.expected_monthly_paise ?? null,
            wage_negotiable: v.negotiable,
          },
          ...old.filter((x) => !x.is_primary && x.trade_code !== trade).map((x) => ({
            trade_code: x.trade_code, is_primary: false, experience_years: x.experience_years, skill_level: x.skill_level,
            expected_hourly_paise: x.expected_hourly_paise, expected_daily_paise: x.expected_daily_paise,
            expected_monthly_paise: x.expected_monthly_paise, wage_negotiable: x.wage_negotiable,
          })),
        ],
      });
    },
    onSuccess: (data) => {
      qc.setQueryData(["worker-profile"], data);
      void qc.invalidateQueries({ queryKey: ["worker", data.user_id] });
      void qc.invalidateQueries({ queryKey: ["job-feed"] });
    },
  });
  return { v, set, trade, locality, trades, localities, skillList, save };
}
export type ProfileForm = ReturnType<typeof useProfileForm>;
type Props = { form: ProfileForm };

export function AboutFields({ form: { v, set }, photoUrl }: Props & { photoUrl?: string | null }) {
  const t = useTranslations("workerProfile");
  return (
    <div className="space-y-4">
      <PhotoField label={t("photo")} kind="PROFILE_PHOTO" currentUrl={photoUrl} onUploaded={(photoId) => set({ photoId })} />
      <Input label={t("name")} value={v.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" minLength={2} maxLength={60} required />
      <Textarea label={t("bio")} hint={t("bioHint")} rows={3} maxLength={500} value={v.bio} onChange={(e) => set({ bio: e.target.value })} />
    </div>
  );
}

export function TradeFields({ form: { v, set, trade, trades, skillList } }: Props) {
  const t = useTranslations("workerProfile");
  const L = useLabels();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label={t("trade")} value={trade} onChange={(e) => set({ trade: e.target.value, skills: [] })}
        options={(trades.data?.items ?? []).map((x) => ({ value: x.code, label: L.label(x) }))} />
      <Input label={t("years")} type="number" inputMode="numeric" min={0} max={60} value={v.years} onChange={(e) => set({ years: e.target.value })} />
      <div className="sm:col-span-2">
        <ChipSelect label={t("skills")} value={v.skills} onChange={(skills) => set({ skills })}
          options={(skillList.data?.items ?? []).map((s) => ({ value: s.code, label: L.label(s) }))} />
      </div>
      <Input label={t("wage")} type="number" inputMode="numeric" min={1} max={100000} value={v.wage} onChange={(e) => set({ wage: e.target.value })} />
      <label className="flex min-h-touch cursor-pointer items-center gap-3 self-end rounded-control border border-border px-4">
        <input type="checkbox" checked={v.negotiable} onChange={(e) => set({ negotiable: e.target.checked })} className="h-5 w-5 accent-brand" />
        {t("negotiable")}
      </label>
    </div>
  );
}

export function AreaFields({ form: { v, set, locality, localities } }: Props) {
  const t = useTranslations("workerProfile");
  const L = useLabels();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label={t("locality")} value={locality} onChange={(e) => set({ locality: e.target.value, point: null })}
        options={(localities.data?.items ?? []).map((l) => ({ value: l.id, label: L.place(l) }))} />
      <Select label={t("radius")} value={v.radius} onChange={(e) => set({ radius: e.target.value })}
        options={[...new Set(["2", "5", "10", "15", "25", v.radius])].sort((a, b) => Number(a) - Number(b)).map((km) => ({ value: km, label: t("km", { km }) }))} />
      <div className="sm:col-span-2">
        <LocationPicker area={areaOf(localities.data?.items, locality, L.place)} value={v.point} onChange={(point) => set({ point })} />
      </div>
    </div>
  );
}
