"use client";
/**
 * Post a job (/hire/jobs/new). One position per job in the MVP form (the API takes up to 10).
 * "Need someone now" = INSTANT: publishing sends offers to the 5 best-ranked workers at once.
 * Endpoints: POST /jobs, POST /jobs/{id}/publish, POST /media (job photo)
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useTranslations } from "next-intl";
import { LocationPicker } from "@/components/map/LocationPicker";
import { areaOf } from "@/components/map/area";
import type { LatLng } from "@/components/map";
import { api, uploadPhoto } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { useRouter } from "@/i18n/navigation";

export function JobPostScreen() {
  const router = useRouter();
  const t = useTranslations("jobPost");
  const L = useLabels();
  const TYPES = [
    { value: "INSTANT", label: t("kindInstant") },
    { value: "PROJECT", label: t("kindProject") },
    { value: "EMPLOYMENT", label: t("kindEmployment") },
  ];
  const UNITS = [
    { value: "DAY", label: t("unitDay") },
    { value: "JOB", label: t("unitJob") },
    { value: "HOUR", label: t("unitHour") },
    { value: "MONTH", label: t("unitMonth") },
  ];
  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades });
  const localities = useQuery({ queryKey: ["localities"], queryFn: api.localities });
  const [f, setF] = useState({
    type: "INSTANT", title: "", trade: "", locality: "", pay: "", unit: "DAY", openings: "1",
    arrive: "60", start: "", days: "3", address: "", description: "",
  });
  const [skills, setSkills] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [point, setPoint] = useState<LatLng | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setF((v) => ({ ...v, trade: v.trade || trades.data?.items[0]?.code || "", locality: v.locality || localities.data?.items[0]?.id || "" }));
  }, [trades.data, localities.data]);
  const skillList = useQuery({ queryKey: ["skills", f.trade], queryFn: () => api.skills(f.trade), enabled: Boolean(f.trade) });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const post = useMutation({
    mutationFn: async () => {
      const job = await api.createJob({
        demand_type: f.type,
        title: f.title,
        description: f.description || null,
        locality_id: f.locality,
        ...(point ?? {}), // exact job point, kept private; without it the API uses the area centre
        address_line: f.address || null,
        arrive_within_min: f.type === "INSTANT" ? Number(f.arrive) : null,
        start_at: f.type === "PROJECT" && f.start ? new Date(f.start).toISOString() : null,
        duration_days: f.type === "PROJECT" ? Number(f.days) : null,
        employment_type: f.type === "EMPLOYMENT" ? "FULL_TIME" : null,
        media_ids: photo ? [photo] : [],
        positions: [
          { trade_code: f.trade, required_skills: skills, openings: Number(f.openings), pay_paise: Math.round(Number(f.pay) * 100), pay_unit: f.unit },
        ],
      });
      await api.publishJob(job.id);
      return job;
    },
    onSuccess: (job) => router.push(`/hire/jobs/${job.id}`),
    onError: (e) => setError(L.error(e)),
  });

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <FadeIn delay={0.05}>
        <Card>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              post.mutate();
            }}
          >
            <Select label={t("kind")} value={f.type} onChange={set("type")} options={TYPES} />
            <Input label={t("jobTitle")} value={f.title} onChange={set("title")} minLength={5} maxLength={100} placeholder={t("titlePlaceholder")} required />
            <Select label={t("trade")} value={f.trade} onChange={(e) => { setF({ ...f, trade: e.target.value }); setSkills([]); }}
              options={(trades.data?.items ?? []).map((tr) => ({ value: tr.code, label: L.label(tr) }))} />
            <Select label={t("locality")} value={f.locality} onChange={set("locality")}
              options={(localities.data?.items ?? []).map((l) => ({ value: l.id, label: L.place(l) }))} />
            <div className="md:col-span-2">
              <LocationPicker area={areaOf(localities.data?.items, f.locality, L.place)} value={point} onChange={setPoint} />
            </div>
            <Input label={t("pay")} type="number" min={1} value={f.pay} onChange={set("pay")} required />
            <Select label={t("payIs")} value={f.unit} onChange={set("unit")} options={UNITS} />
            <Input label={t("openings")} type="number" min={1} max={100} value={f.openings} onChange={set("openings")} />
            {f.type === "INSTANT" ? (
              <Select label={t("arrive")} value={f.arrive} onChange={set("arrive")}
                options={[{ value: "30", label: t("min30") }, { value: "60", label: t("h1") }, { value: "120", label: t("h2") }]} />
            ) : null}
            {f.type === "PROJECT" ? (
              <>
                <Input label={t("start")} type="datetime-local" value={f.start} onChange={set("start")} required />
                <Input label={t("days")} type="number" min={1} max={365} value={f.days} onChange={set("days")} />
              </>
            ) : null}
            <Input label={t("address")} value={f.address} onChange={set("address")} maxLength={200} />
            <Input label={t("details")} value={f.description} onChange={set("description")} maxLength={2000} />
            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-sm font-medium">{t("skills")}</legend>
              <div className="flex flex-wrap gap-2">
                {(skillList.data?.items ?? []).map((s) => {
                  const on = skills.includes(s.code);
                  return (
                    <button type="button" key={s.code} aria-pressed={on}
                      onClick={() => setSkills(on ? skills.filter((x) => x !== s.code) : [...skills, s.code])}
                      className={`min-h-touch rounded-control border px-4 text-sm transition-colors ${on ? "border-brand bg-brand-soft font-bold underline decoration-2 underline-offset-4" : "border-border hover:bg-surface-2"}`}>
                      {L.label(s)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <label className="inline-flex min-h-touch cursor-pointer items-center rounded-control border border-border px-4 text-sm">
                {photo ? t("photoAdded") : t("photoAdd")}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try { setPhoto((await uploadPhoto(file, "JOB_PHOTO")).media_id); } catch (err) { setError(L.error(err)); }
                  }} />
              </label>
              <Button type="submit" variant={f.type === "INSTANT" ? "accent" : "primary"} className="ml-auto" disabled={post.isPending}>
                {post.isPending ? t("posting") : f.type === "INSTANT" ? t("findNow") : t("post")}
              </Button>
            </div>
            {error ? <p role="alert" className="text-sm text-danger md:col-span-2">{error}</p> : null}
          </form>
        </Card>
      </FadeIn>
    </section>
  );
}
