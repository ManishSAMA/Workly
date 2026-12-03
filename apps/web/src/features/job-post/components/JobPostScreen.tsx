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
import { api, errorText, uploadPhoto } from "@/lib/api/marketplace";
import { useRouter } from "@/i18n/navigation";

const TYPES = [
  { value: "INSTANT", label: "Need someone now (instant)" },
  { value: "PROJECT", label: "Project (some days of work)" },
  { value: "EMPLOYMENT", label: "Job opening (employment)" },
];
const UNITS = [
  { value: "DAY", label: "per day" },
  { value: "JOB", label: "for the whole job" },
  { value: "HOUR", label: "per hour" },
  { value: "MONTH", label: "per month" },
];

export function JobPostScreen() {
  const router = useRouter();
  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades });
  const localities = useQuery({ queryKey: ["localities"], queryFn: api.localities });
  const [f, setF] = useState({
    type: "INSTANT", title: "", trade: "", locality: "", pay: "", unit: "DAY", openings: "1",
    arrive: "60", start: "", days: "3", address: "", description: "",
  });
  const [skills, setSkills] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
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
    onError: (e) => setError(errorText(e)),
  });

  return (
    <section className="space-y-6">
      <ScreenHeader title="Post a job" description="Tell us what you need. We rank the best workers nearby." />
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
            <Select label="What kind of work?" value={f.type} onChange={set("type")} options={TYPES} />
            <Input label="Title" value={f.title} onChange={set("title")} minLength={5} maxLength={100} placeholder="Kitchen tap leaking" required />
            <Select label="Trade" value={f.trade} onChange={(e) => { setF({ ...f, trade: e.target.value }); setSkills([]); }}
              options={(trades.data?.items ?? []).map((t) => ({ value: t.code, label: `${t.label_en} / ${t.label_hi}` }))} />
            <Select label="Locality" value={f.locality} onChange={set("locality")}
              options={(localities.data?.items ?? []).map((l) => ({ value: l.id, label: l.name_en }))} />
            <Input label="Pay (₹)" type="number" min={1} value={f.pay} onChange={set("pay")} required />
            <Select label="Pay is" value={f.unit} onChange={set("unit")} options={UNITS} />
            <Input label="Workers needed" type="number" min={1} max={100} value={f.openings} onChange={set("openings")} />
            {f.type === "INSTANT" ? (
              <Select label="Arrive within" value={f.arrive} onChange={set("arrive")}
                options={[{ value: "30", label: "30 minutes" }, { value: "60", label: "1 hour" }, { value: "120", label: "2 hours" }]} />
            ) : null}
            {f.type === "PROJECT" ? (
              <>
                <Input label="Start" type="datetime-local" value={f.start} onChange={set("start")} required />
                <Input label="Days of work" type="number" min={1} max={365} value={f.days} onChange={set("days")} />
              </>
            ) : null}
            <Input label="Address (shown only to the worker you hire)" value={f.address} onChange={set("address")} maxLength={200} />
            <Input label="Details (optional)" value={f.description} onChange={set("description")} maxLength={2000} />
            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-sm font-medium">Skills needed (optional)</legend>
              <div className="flex flex-wrap gap-2">
                {(skillList.data?.items ?? []).map((s) => {
                  const on = skills.includes(s.code);
                  return (
                    <button type="button" key={s.code} aria-pressed={on}
                      onClick={() => setSkills(on ? skills.filter((x) => x !== s.code) : [...skills, s.code])}
                      className={`min-h-touch rounded-pill border px-4 text-sm transition-colors ${on ? "border-brand bg-brand-soft text-brand" : "border-border"}`}>
                      {s.label_en}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <label className="inline-flex min-h-touch cursor-pointer items-center rounded-pill border border-border px-4 text-sm">
                {photo ? "Photo added" : "Add a photo (optional)"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try { setPhoto((await uploadPhoto(file, "JOB_PHOTO")).media_id); } catch (err) { setError(errorText(err)); }
                  }} />
              </label>
              <Button type="submit" className="ml-auto" disabled={post.isPending}>
                {post.isPending ? "Posting…" : f.type === "INSTANT" ? "Find a worker now" : "Post job"}
              </Button>
            </div>
            {error ? <p role="alert" className="text-sm text-danger md:col-span-2">{error}</p> : null}
          </form>
        </Card>
      </FadeIn>
    </section>
  );
}
