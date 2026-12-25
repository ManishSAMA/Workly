"use client";
/**
 * Shown instead of a worker or hiring page when the account does not have that role yet.
 * Asks for the name if it is missing and adds the role here, without a detour to the account
 * page. A new worker goes on to the set-up steps; a hirer sees the page they came for.
 * Endpoints: GET /me, PATCH /me, POST /me/capabilities/{worker|demand}
 */
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useLabels } from "@/lib/i18n/useLabels";
import { useAddCapability, useMe, useUpdateMe } from "../hooks";
import { displayNameSchema } from "../schema";

const SETUP = "/worker/onboarding";

export function AddRole({ cap }: { cap: "worker" | "demand" }) {
  const t = useTranslations("auth.guard");
  const ta = useTranslations("account");
  const L = useLabels();
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const update = useUpdateMe();
  const addRole = useAddCapability();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const start = useMutation({
    mutationFn: async () => {
      if (!me.data!.display_name) await update.mutateAsync({ expected_version: me.data!.version, display_name: name.trim() });
      if (cap === "worker" && pathname !== SETUP) router.push(SETUP);
      await addRole.mutateAsync(cap); // the page behind this card appears as soon as the role is there
    },
  });

  if (me.isPending) return <Skeleton className="mx-auto h-64 max-w-md" />;
  if (me.isError) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  const needsName = !me.data.display_name;
  return (
    <Card className="mx-auto max-w-md border-fg p-6 shadow-hard">
      <h1 className="text-2xl font-extrabold leading-tight">{t(cap === "worker" ? "workerTitle" : "demandTitle")}</h1>
      <p className="mt-2 text-muted text-pretty">{t(cap === "worker" ? "workerBody" : "demandBody")}</p>
      <form
        noValidate
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const bad = needsName && !displayNameSchema.safeParse(name).success;
          setNameError(bad ? ta("nameError") : undefined);
          if (!bad) start.mutate();
        }}
      >
        {needsName ? (
          <Input label={ta("nameLabel")} hint={ta("nameHint")} error={nameError} value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        ) : null}
        <Button type="submit" block disabled={start.isPending}>{t(cap === "worker" ? "workerCta" : "demandCta")}</Button>
        {start.isError ? <p role="alert" className="text-sm text-danger">{L.error(start.error)}</p> : null}
      </form>
    </Card>
  );
}
