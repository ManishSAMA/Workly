"use client";
/**
 * Set up a worker profile in three short steps (/worker/onboarding): you, your trade, your area.
 * The last button saves, publishes and turns on duty, so a new worker can get a job at once.
 * Nothing is lost between the steps; a worker who has a profile goes to the normal form instead.
 * Endpoints: PUT /worker/profile, POST /worker/profile/publish, PUT /worker/availability
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useWorkerProfile } from "@/components/domain/WithWorkerProfile";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { CheckmarkDraw } from "@/components/motion/CheckmarkDraw";
import { duration, ease } from "@/components/motion/tokens";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { AboutFields, AreaFields, TradeFields, useProfileForm } from "@/features/worker-profile";
import { api } from "@/lib/api/marketplace";
import { useSession } from "@/lib/auth/SessionProvider";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";
import { Link, useRouter } from "@/i18n/navigation";

const STEPS = ["about", "trade", "area"] as const;

export function OnboardingScreen() {
  const profile = useWorkerProfile();
  const router = useRouter();
  // Decided once, on the first answer: saving the last step creates the profile, and that must not
  // send the user away before they see that they are done.
  const [stage, setStage] = useState<"loading" | "steps" | "finished">("loading");
  const { isSuccess, data } = profile;
  useEffect(() => {
    if (stage !== "loading" || !isSuccess) return;
    if (data) router.replace("/worker/profile");
    else setStage("steps");
  }, [stage, isSuccess, data, router]);
  if (stage === "finished") return <Finished />;
  if (stage === "steps") return <Steps onFinished={() => setStage("finished")} />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  return <Skeleton className="h-80 rounded-card" />;
}

function Steps({ onFinished }: { onFinished: () => void }) {
  const t = useTranslations("onboarding");
  const tp = useTranslations("workerProfile");
  const tc = useTranslations("common2");
  const L = useLabels();
  const qc = useQueryClient();
  const { session } = useSession();
  const form = useProfileForm(null, session?.user.display_name ?? "");
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const key = STEPS[step]!;
  const finish = useMutation({
    mutationFn: async () => {
      await form.save.mutateAsync();
      await api.publishProfile(true);
      await api.setAvailability(true);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["worker-profile"] }); },
  });
  function go(to: number) {
    setStep(to);
    requestAnimationFrame(() => heading.current?.focus());
  }
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <ScreenHeader title={t("title")} description={t("description")} />
      <div className="space-y-2">
        <p className="font-mono text-xs font-bold uppercase text-muted">{t("step", { n: step + 1, of: STEPS.length })}</p>
        <div className="flex gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => <span key={s} className={cn("h-2.5 flex-1 rounded-[3px] border border-fg transition-colors duration-300", i <= step ? "bg-accent" : "bg-surface")} />)}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) go(step + 1);
          else finish.mutate(undefined, { onSuccess: onFinished });
        }}
      >
        <Card className="space-y-5 border-fg shadow-hard">
          <AnimatePresence mode="wait" initial={false}>
            <m.div key={key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: duration.fast, ease: ease.standard }} className="space-y-4">
              <h2 ref={heading} tabIndex={-1} className="text-2xl font-extrabold outline-none">{tp(`sections.${key}`)}</h2>
              <p className="text-muted">{t(`hints.${key}`)}</p>
              {key === "about" ? <AboutFields form={form} /> : key === "trade" ? <TradeFields form={form} /> : <AreaFields form={form} />}
            </m.div>
          </AnimatePresence>
          {finish.isError ? <p role="alert" className="text-danger">{L.error(finish.error)}</p> : null}
          <div className="flex gap-2">
            {step > 0 ? <Button type="button" variant="ghost" onClick={() => go(step - 1)}>{tc("back")}</Button> : null}
            <Button type="submit" className="ml-auto" variant={step === STEPS.length - 1 ? "accent" : "primary"} disabled={finish.isPending}>
              {step < STEPS.length - 1 ? t("next") : finish.isPending ? tc("saving") : t("finish")}
            </Button>
          </div>
        </Card>
      </form>
    </section>
  );
}

function Finished() {
  const t = useTranslations("onboarding");
  return (
    <Card className="mx-auto flex max-w-lg flex-col items-center gap-4 border-fg py-10 text-center shadow-hard" role="status">
      <CheckmarkDraw />
      <h1 className="display text-4xl">{t("doneTitle")}</h1>
      <p className="text-muted text-pretty">{t("doneBody")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/worker/dashboard" className={buttonStyles("primary")}>{t("toDashboard")}</Link>
        <Link href="/worker/portfolio" className={buttonStyles("secondary")}>{t("addPhotos")}</Link>
      </div>
    </Card>
  );
}
