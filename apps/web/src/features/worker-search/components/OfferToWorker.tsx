"use client";
/**
 * "Offer a job" on a worker's profile: pick one of the hirer's open jobs in this worker's trades
 * and send it. With no job that fits, it leads to posting one.
 * Endpoints: GET /jobs?view=mine, POST /positions/{id}/offers
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { QueryState } from "@/components/ui/QueryState";
import { useToast } from "@/components/ui/Toast";
import { api, type Row } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { Link } from "@/i18n/navigation";

export function OfferToWorker({ worker }: { worker: Row }) {
  const t = useTranslations("offerTo");
  const tn = useTranslations("nav");
  const L = useLabels();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const jobs = useQuery({ queryKey: ["my-jobs"], queryFn: api.myJobs, enabled: open });
  const send = useMutation({
    mutationFn: (positionId: string) => api.sendOffer(positionId, worker.user_id),
    onSuccess: () => { toast(t("sent")); setOpen(false); void qc.invalidateQueries({ queryKey: ["dispatch"] }); },
    onError: (e) => toast(L.error(e), "error"),
  });
  const trades = new Set(worker.trades.map((x: Row) => x.trade_code));
  return (
    <>
      <Button className="w-full sm:w-auto" onClick={() => setOpen(true)}>{t("button")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("title", { name: worker.display_name })}>
        <QueryState query={jobs}>
          {({ items }) => {
            const fits = items
              .filter((j) => ["OPEN", "PARTIALLY_FILLED"].includes(j.status))
              .flatMap((j) => j.positions.filter((p: Row) => trades.has(p.trade_code) && p.filled_count < p.openings).map((p: Row) => ({ j, p })));
            if (fits.length === 0) {
              return (
                <div className="space-y-4">
                  <p className="text-muted">{t("none")}</p>
                  <Link href="/hire/jobs/new" className={buttonStyles("primary", "w-full")}>{tn("postJob")}</Link>
                </div>
              );
            }
            return (
              <ul className="space-y-2">
                {fits.map(({ j, p }) => (
                  <li key={p.id}>
                    <button type="button" disabled={send.isPending} onClick={() => send.mutate(p.id)}
                      className="w-full rounded-control border border-border p-4 text-left transition-colors hover:border-fg hover:bg-surface-2 disabled:opacity-50">
                      <span className="block font-bold">{j.title}</span>
                      <span className="block text-sm text-muted num">{p.trade_label} · {L.pay(p.pay_paise, p.pay_unit)} · {j.locality_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            );
          }}
        </QueryState>
      </Dialog>
    </>
  );
}
