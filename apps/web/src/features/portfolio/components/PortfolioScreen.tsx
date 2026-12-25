"use client";
/**
 * Photos of past work (/worker/portfolio), at most 12: add one with a caption, or delete it.
 * Endpoints: GET /worker/profile, POST /media, POST /worker/portfolio, DELETE /worker/portfolio/{id}
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useWorkerProfile, WithWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { PhotoField } from "@/components/ui/PhotoField";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";

const MAX = 12; // the same limit as MAX_PORTFOLIO in the API

export function PortfolioScreen() {
  const t = useTranslations("portfolio");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const profile = useWorkerProfile();
  const refresh = () => qc.invalidateQueries({ queryKey: ["worker-profile"] });
  const onError = (e: unknown) => toast(L.error(e), "error");
  const close = () => { setOpen(false); setMediaId(null); setCaption(""); };
  const add = useMutation({
    mutationFn: () => api.addPortfolio({ media_id: mediaId!, caption: caption.trim() || null }),
    onSuccess: () => { toast(t("added")); close(); void refresh(); },
    onError,
  });
  const remove = useMutation({ mutationFn: api.deletePortfolio, onSuccess: () => { toast(t("removed")); void refresh(); }, onError });
  const items: Row[] = profile.data?.portfolio ?? [];
  const addButton = <Button onClick={() => setOpen(true)} disabled={items.length >= MAX}><Icon name="camera" /> {t("add")}</Button>;
  return (
    <section className="space-y-6">
      <ScreenHeader title={t("title")} description={t("description", { count: items.length, max: MAX })} action={items.length ? addButton : null} />
      <WithWorkerProfile>
        {() => items.length === 0 ? <EmptyState icon="camera" title={t("empty")} body={t("emptyBody")} action={addButton} /> : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {items.map((i) => (
              <li key={i.id} className="overflow-hidden rounded-card border border-border bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed URL that expires */}
                <img src={i.url} alt={i.caption ?? t("photo")} loading="lazy" className="aspect-square w-full object-cover" />
                <div className="flex min-h-touch items-center justify-between gap-2 pl-3">
                  <p className="line-clamp-2 text-sm">{i.caption}</p>
                  <ConfirmButton variant="ghost" className="shrink-0 px-3" aria-label={t("remove")} title={t("removeTitle")} body={t("removeBody")} confirmLabel={t("remove")} onConfirm={() => remove.mutateAsync(i.id)}>
                    <Icon name="trash" />
                  </ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </WithWorkerProfile>
      <Dialog open={open} onClose={close} title={t("add")}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (mediaId) add.mutate(); }}>
          <PhotoField label={t("photo")} kind="PORTFOLIO" onUploaded={setMediaId} />
          <Input label={t("caption")} placeholder={t("captionPlaceholder")} value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} />
          <Button type="submit" block disabled={!mediaId || add.isPending}>{t("save")}</Button>
        </form>
      </Dialog>
    </section>
  );
}
