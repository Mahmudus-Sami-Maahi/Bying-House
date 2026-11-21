import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { LoginForm } from "@/components/admin/login-form";
import { Notice } from "@/components/admin/ui";
import { safeNextPath } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <section className="grain relative hidden flex-col justify-between overflow-hidden bg-night p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10 text-white" />
          <span className="flex flex-col leading-none">
            <span className="text-[1.15rem] font-extrabold">MetaMax</span>
            <span className="mt-1 text-[0.62rem] font-semibold tracking-[0.42em] text-gold-bright uppercase">Admin</span>
          </span>
        </div>
        <div>
          <p className="max-w-md font-display text-5xl leading-[1.05] font-medium">
            Manage the website, the catalogue and <span className="text-gold-bright italic">buyer inquiries.</span>
          </p>
          <p className="mt-6 max-w-sm text-sm text-white/60">
            Restricted area for MetaMax Fashions staff. Every sign-in is recorded.
          </p>
        </div>
        <Link href="/" className="text-sm text-white/60 hover:text-white">
          ← Back to the public website
        </Link>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="size-9 text-ink" />
            <span className="text-lg font-extrabold">
              MetaMax <span className="text-gold">Admin</span>
            </span>
          </div>
          <h1 className="font-display text-3xl font-medium">Sign in</h1>
          <p className="mt-2 mb-8 text-sm text-muted">Use the email and password your administrator gave you.</p>
          {/* The placeholder must not be a working form: anything typed into it would be lost when the real form arrives. */}
          <Suspense fallback={<LoginFormSkeleton />}>
            <LoginFormWithTarget searchParams={searchParams} />
          </Suspense>
          <p className="mt-8 text-xs text-muted">
            Forgotten your password? Ask an Owner to set a new one for you; there is no reset email.
          </p>
        </div>
      </section>
    </main>
  );
}

function LoginFormSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i}>
          <div className="mb-1.5 h-4 w-20 rounded bg-surface-muted" />
          <div className="h-12 rounded-lg border border-line bg-surface" />
        </div>
      ))}
      <div className="h-14 rounded-full bg-surface-muted" />
    </div>
  );
}

async function LoginFormWithTarget({ searchParams }: Pick<PageProps<"/admin/login">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : undefined);
  return (
    <>
      {params.expired === "1" && (
        <div className="mb-6">
          <Notice>Your session has ended. Please sign in again.</Notice>
        </div>
      )}
      <LoginForm next={next} />
    </>
  );
}
