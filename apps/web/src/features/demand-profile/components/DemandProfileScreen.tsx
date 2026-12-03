"use client";
/**
 * Hirer profile (/hire/profile): the name workers see on offers, the kind of hirer and the
 * home locality. The API creates the profile with the hiring role, so GET normally succeeds.
 * Endpoints: GET/PUT /demand/profile, GET /catalog/localities
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FadeIn } from "@/components/motion/FadeIn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ApiError } from "@/lib/api/errors";
import { api } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const KINDS = ["HOUSEHOLD", "CONTRACTOR", "EMPLOYER"] as const;

export function DemandProfileScreen() {
  const t = useTranslations("demandProfile");
  const tc = useTranslations("common2");
  const L = useLabels();
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["demand-profile"],
    queryFn: () => api.demandProfile().catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
  });
  const localities = useQuery({ queryKey: ["localities"], queryFn: api.localities });
  const [f, setF] = useState({ name: "", kind: "HOUSEHOLD", business: "", locality: "" });

  useEffect(() => {
    const p = profile.data;
    setF({
      name: p?.display_name ?? "",
      kind: p?.account_kind ?? "HOUSEHOLD",
      business: p?.business_name ?? "",
      locality: p?.locality_id ?? "",
    });
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () =>
      api.saveDemandProfile({
        display_name: f.name,
        account_kind: f.kind,
        business_name: f.kind === "HOUSEHOLD" ? null : f.business || null,
        locality_id: f.locality || null,
      }),
    onSuccess: (data) => qc.setQueryData(["demand-profile"], data),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <FadeIn delay={0.04}>
        <Card className="max-w-2xl">
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Input label={t("name")} value={f.name} onChange={set("name")} minLength={2} maxLength={60} required />
            <Select label={t("kind")} value={f.kind} onChange={set("kind")} options={KINDS.map((k) => ({ value: k, label: t(k) }))} />
            {f.kind !== "HOUSEHOLD" ? (
              <Input label={t("business")} value={f.business} onChange={set("business")} maxLength={100} />
            ) : null}
            <Select
              label={t("locality")}
              value={f.locality}
              onChange={set("locality")}
              options={[{ value: "", label: tc("none") }, ...(localities.data?.items ?? []).map((l) => ({ value: l.id, label: L.place(l) }))]}
            />
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              {save.isSuccess ? <p role="status" className="text-sm text-success">{tc("saved")}</p> : null}
              {save.isError ? <p role="alert" className="text-sm text-danger">{L.error(save.error)}</p> : null}
              <Button type="submit" className="ml-auto" disabled={save.isPending}>
                {save.isPending ? tc("saving") : tc("save")}
              </Button>
            </div>
          </form>
        </Card>
      </FadeIn>
    </section>
  );
}
