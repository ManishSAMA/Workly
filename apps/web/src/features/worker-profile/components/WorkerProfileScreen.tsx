"use client";
/**
 * WorkerProfileScreen (/worker/profile): the worker builds and publishes their profile.
 *
 * MVP: one primary trade, its skills, experience, expected daily wage, locality and an
 * optional photo. "Use my location" sends the device point; it is never shown to anyone,
 * hirers only see a point snapped to ~500 m.
 * Endpoints: GET/PUT /worker/profile, POST /worker/profile/publish|pause, PUT /worker/availability, POST /media
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FadeIn } from "@/components/motion/FadeIn";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ApiError } from "@/lib/api/errors";
import { api, errorText, uploadPhoto, type Row } from "@/lib/api/marketplace";
import { humanize } from "@/lib/utils";

export function WorkerProfileScreen() {
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["worker-profile"],
    queryFn: () => api.workerProfile().catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
  });
  const trades = useQuery({ queryKey: ["trades"], queryFn: api.trades });
  const localities = useQuery({ queryKey: ["localities"], queryFn: api.localities });

  const [form, setForm] = useState({ name: "", trade: "", years: "1", wage: "", locality: "", bio: "" });
  const [skills, setSkills] = useState<string[]>([]);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  // Fill the form once from the saved profile (or sensible first choices).
  useEffect(() => {
    const p = profile.data;
    const primary = p?.trades?.[0];
    setForm({
      name: p?.display_name ?? "",
      trade: primary?.trade_code ?? trades.data?.items[0]?.code ?? "",
      years: String(primary?.experience_years ?? 1),
      wage: primary?.expected_daily_paise ? String(primary.expected_daily_paise / 100) : "",
      locality: p?.locality_id ?? localities.data?.items[0]?.id ?? "",
      bio: p?.bio ?? "",
    });
    setSkills((p?.skills ?? []).map((s: Row) => s.code));
    setPhotoId(p?.photo_media_id ?? null);
  }, [profile.data, trades.data, localities.data]);

  const skillList = useQuery({
    queryKey: ["skills", form.trade],
    queryFn: () => api.skills(form.trade),
    enabled: Boolean(form.trade),
  });

  const save = useMutation({
    mutationFn: () =>
      api.saveWorkerProfile({
        display_name: form.name,
        bio: form.bio || null,
        locality_id: form.locality,
        ...(point ?? {}),
        photo_media_id: photoId,
        skills: skills.filter((s) => skillList.data?.items.some((k) => k.code === s)),
        trades: [
          {
            trade_code: form.trade,
            is_primary: true,
            experience_years: Number(form.years) || 0,
            expected_daily_paise: form.wage ? Math.round(Number(form.wage) * 100) : null,
          },
        ],
      }),
    onSuccess: (data) => {
      qc.setQueryData(["worker-profile"], data);
      setMessage("Saved.");
    },
    onError: (e) => setMessage(errorText(e)),
  });
  const publish = useMutation({
    mutationFn: (on: boolean) => api.publishProfile(on),
    onSuccess: (data) => qc.setQueryData(["worker-profile"], data),
    onError: (e) => setMessage(errorText(e)),
  });
  const available = useMutation({
    mutationFn: (on: boolean) => api.setAvailability(on),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["worker-profile"] }),
    onError: (e) => setMessage(errorText(e)),
  });

  const p = profile.data;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <section className="space-y-6">
      <ScreenHeader
        title="My worker profile"
        description="Hirers near you see this. Your exact location is never shown."
        action={p ? <Badge tone={p.publication_state === "PUBLISHED" ? "success" : "warning"}>{humanize(p.publication_state)}</Badge> : null}
      />

      {p ? (
        <FadeIn delay={0.04}>
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{p.available_now ? "You are available now" : "You are not available now"}</p>
              <p className="text-sm text-muted">Instant jobs are offered only to workers who are available.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant={p.available_now ? "secondary" : "primary"} onClick={() => available.mutate(!p.available_now)}>
                {p.available_now ? "Stop" : "Available now (4 h)"}
              </Button>
              <Button variant="secondary" onClick={() => publish.mutate(p.publication_state !== "PUBLISHED")}>
                {p.publication_state === "PUBLISHED" ? "Pause profile" : "Publish profile"}
              </Button>
            </div>
          </Card>
        </FadeIn>
      ) : null}

      <FadeIn delay={0.08}>
        <Card>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Input label="Name" value={form.name} onChange={set("name")} minLength={2} maxLength={60} required />
            <Select
              label="Locality"
              value={form.locality}
              onChange={set("locality")}
              options={(localities.data?.items ?? []).map((l) => ({ value: l.id, label: `${l.name_en}` }))}
            />
            <Select
              label="Trade"
              value={form.trade}
              onChange={(e) => {
                setForm({ ...form, trade: e.target.value });
                setSkills([]);
              }}
              options={(trades.data?.items ?? []).map((t) => ({ value: t.code, label: `${t.label_en} / ${t.label_hi}` }))}
            />
            <Input label="Years of experience" type="number" min={0} max={60} value={form.years} onChange={set("years")} />
            <Input label="Expected daily wage (₹)" type="number" min={0} value={form.wage} onChange={set("wage")} />
            <Input label="About you (optional)" value={form.bio} onChange={set("bio")} maxLength={500} />

            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-sm font-medium">Skills</legend>
              <div className="flex flex-wrap gap-2">
                {(skillList.data?.items ?? []).map((s) => {
                  const on = skills.includes(s.code);
                  return (
                    <button
                      type="button"
                      key={s.code}
                      aria-pressed={on}
                      onClick={() => setSkills(on ? skills.filter((x) => x !== s.code) : [...skills, s.code])}
                      className={`min-h-touch rounded-pill border px-4 text-sm transition-colors ${on ? "border-brand bg-brand-soft text-brand" : "border-border"}`}
                    >
                      {s.label_en}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <label className="inline-flex min-h-touch cursor-pointer items-center rounded-pill border border-border px-4 text-sm">
                {photoId ? "Change photo" : "Add photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      setPhotoId((await uploadPhoto(file, "PROFILE_PHOTO")).media_id);
                      setMessage("Photo uploaded. Save to keep it.");
                    } catch (err) {
                      setMessage(errorText(err));
                    }
                  }}
                />
              </label>
              {/* Signed Supabase URL that expires in 15 min: next/image caching does not fit. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p?.photo_url ? <img src={p.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : null}
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  navigator.geolocation?.getCurrentPosition(
                    (pos) => {
                      setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                      setMessage("Location added. Save to keep it.");
                    },
                    () => setMessage("Location not available. The locality centre is used."),
                  )
                }
              >
                {point ? "Location added" : "Use my location"}
              </Button>
              <Button type="submit" disabled={save.isPending} className="ml-auto">
                {save.isPending ? "Saving…" : "Save profile"}
              </Button>
            </div>
            {message ? (
              <p role="status" className="text-sm text-muted md:col-span-2">
                {message}
              </p>
            ) : null}
          </form>
        </Card>
      </FadeIn>
    </section>
  );
}
