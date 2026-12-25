// Route /policies/[policy] — thin by design: renders a screen from src/features/privacy (Folder Structure §9.2).
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { POLICIES, PolicyScreen, type Policy } from "@/features/privacy/policy";

type Props = { params: Promise<{ locale: string; policy: string }> };

const isPolicy = (p: string): p is Policy => Object.hasOwn(POLICIES, p);

export async function generateMetadata({ params }: Props) {
  const { locale, policy } = await params;
  if (!isPolicy(policy)) return {};
  return { title: (await getTranslations({ locale, namespace: "policy" }))(`${policy}.title`) };
}

export default async function Page({ params }: Props) {
  const { policy } = await params;
  if (!isPolicy(policy)) notFound();
  return <PolicyScreen policy={policy} />;
}
