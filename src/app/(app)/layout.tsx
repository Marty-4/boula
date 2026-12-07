import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const balance = await getStore().getBalance(user.id);

  return (
    <AppShell
      user={{ displayName: user.displayName, phone: user.phone }}
      balance={balance}
      demo={user.demo}
    >
      {children}
    </AppShell>
  );
}
