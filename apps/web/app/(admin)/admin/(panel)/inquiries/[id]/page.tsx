import { Mail, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { InquiryNoteForm } from "@/components/admin/inquiry-forms";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { assignInquiry, deleteInquiry, retryInquiryEmail, setInquiryStatus } from "@/lib/admin/inquiry-actions";
import { INQUIRY_STATUS, INQUIRY_STATUS_KEYS, INQUIRY_TYPE, type InquiryStatusKey } from "@/lib/admin/inquiry-labels";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Inquiry" };

const EMAIL_KIND: Record<string, string> = {
  INQUIRY_NOTIFICATION: "Notification to the team",
  INQUIRY_ACKNOWLEDGEMENT: "Acknowledgement to the buyer",
};
const EMAIL_STATUS: Record<string, { label: string; tone: "neutral" | "success" | "danger" }> = {
  PENDING: { label: "Queued", tone: "neutral" },
  SENDING: { label: "Sending", tone: "neutral" },
  SENT: { label: "Sent", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
};

export default function InquiryPage({ params }: PageProps<"/admin/inquiries/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Inquiry params={params} />
    </Suspense>
  );
}

async function Inquiry({ params }: Pick<PageProps<"/admin/inquiries/[id]">, "params">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.inquiriesRead)) return <Forbidden permission={PERMISSIONS.inquiriesRead} />;
  const canManage = can(admin, PERMISSIONS.inquiriesManage);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const result = await api("get", "/api/v1/admin/inquiries/{id}", { token: await sessionToken(), params: { id } });
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    return <Notice tone="danger">This inquiry could not be loaded ({result.error.code}).</Notice>;
  }
  const i = result.data;
  const status = INQUIRY_STATUS[i.status as InquiryStatusKey];
  const whatsapp = i.phone ? `https://wa.me/${i.phone.replace(/[^\d]/g, "")}` : null;
  const replySubject = encodeURIComponent(`Re: your ${(INQUIRY_TYPE[i.type] ?? "").toLowerCase()} inquiry — MetaMax Fashions`);

  const rows: [string, React.ReactNode][] = [
    ["Type", INQUIRY_TYPE[i.type] ?? i.type],
    ["Company", i.company],
    ["Country", i.country],
    ["Product category", i.category],
    ["Estimated quantity", i.quantity],
    ["Received", <DateTime key="r" value={i.createdAt} />],
    ["Sent from", i.sourcePath],
    ["Consent", <span key="c">Given <DateTime value={i.consentAt} /> (wording {i.consentTextVersion})</span>],
  ];

  return (
    <>
      <PageHeader
        title={i.name}
        description={[i.company, i.country].filter(Boolean).join(" · ")}
        crumbs={[{ href: "/admin/inquiries", label: "Inquiries" }]}
        action={<Badge tone={status?.tone ?? "neutral"}>{status?.label ?? i.status}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card title="Message">
            <p className="text-[0.9375rem] leading-7 whitespace-pre-line text-ink">{i.message}</p>
            <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
              <a href={`mailto:${encodeURIComponent(i.email)}?subject=${replySubject}`} className={button("primary", "sm")}>
                <Mail className="size-4" aria-hidden="true" /> Reply by e-mail
              </a>
              {i.phone && (
                <a href={`tel:${i.phone.replace(/[^\d+]/g, "")}`} className={button("outline", "sm")}>
                  <Phone className="size-4" aria-hidden="true" /> Call
                </a>
              )}
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={button("outline", "sm")}>
                  <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp<span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </Card>

          <Card title="Notes" description={i.notes.length === 0 ? "No notes yet." : undefined}>
            {i.notes.length > 0 && (
              <ol className="mb-6 space-y-4">
                {i.notes.map((n) => (
                  <li key={n.id} className="rounded-xl bg-surface-muted/70 p-4">
                    <p className="text-sm whitespace-pre-line text-ink">{n.body}</p>
                    <p className="mt-2 text-xs text-muted">
                      {n.author?.name ?? "Former admin"} · <DateTime value={n.createdAt} />
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {canManage && <InquiryNoteForm id={i.id} />}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Contact">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-muted">E-mail</dt>
                <dd>
                  <a href={`mailto:${encodeURIComponent(i.email)}`} className="text-gold hover:underline">
                    {i.email}
                  </a>
                </dd>
              </div>
              {i.phone && (
                <div>
                  <dt className="text-muted">Phone / WhatsApp</dt>
                  <dd>{i.phone}</dd>
                </div>
              )}
              {rows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
          </Card>

          {canManage && (
            <Card title="Progress">
              <p className="mb-2 text-xs font-medium text-ink-soft">Status</p>
              <div className="flex flex-wrap gap-2">
                {INQUIRY_STATUS_KEYS.map((key) => (
                  <form key={key} action={setInquiryStatus.bind(null, i.id, key)}>
                    <SubmitButton
                      size="sm"
                      variant={i.status === key ? "primary" : "outline"}
                      pendingText="…"
                      className="!h-8 !px-3"
                    >
                      {INQUIRY_STATUS[key].label}
                    </SubmitButton>
                  </form>
                ))}
              </div>
              <p className="mt-5 mb-2 text-xs font-medium text-ink-soft">
                Handled by: <span className="font-normal text-ink">{i.handledBy?.name ?? "nobody yet"}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {i.handledBy?.id !== admin.id && (
                  <form action={assignInquiry.bind(null, i.id, admin.id)}>
                    <SubmitButton size="sm" variant="outline" pendingText="…">
                      Assign to me
                    </SubmitButton>
                  </form>
                )}
                {i.handledBy && (
                  <form action={assignInquiry.bind(null, i.id, null)}>
                    <SubmitButton size="sm" variant="outline" pendingText="…">
                      Unassign
                    </SubmitButton>
                  </form>
                )}
              </div>
            </Card>
          )}

          <Card title="E-mails" description={i.emails.length === 0 ? "None (spam is never answered)." : undefined}>
            {i.emails.length > 0 && (
              <ul className="space-y-3 text-sm">
                {i.emails.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {EMAIL_KIND[e.kind] ?? e.kind}
                      <span className="block text-xs text-muted">
                        {e.status === "SENT" && e.sentAt ? (
                          <>
                            sent <DateTime value={e.sentAt} />
                          </>
                        ) : e.lastError ? (
                          `${e.attempts} attempt${e.attempts === 1 ? "" : "s"}: ${e.lastError}`
                        ) : (
                          "waiting to be sent"
                        )}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge tone={EMAIL_STATUS[e.status]?.tone ?? "neutral"}>{EMAIL_STATUS[e.status]?.label ?? e.status}</Badge>
                      {canManage && e.status === "FAILED" && (
                        <form action={retryInquiryEmail.bind(null, i.id, e.id)}>
                          <SubmitButton size="sm" variant="outline" pendingText="…" className="!h-8 !px-3">
                            Send again
                          </SubmitButton>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canManage && (
            <Card title="Erase" description="For data-erasure requests: removes the inquiry with its notes and e-mails. This cannot be undone.">
              <DeleteButton action={deleteInquiry.bind(null, i.id)} confirm={`Erase the inquiry from ${i.name}? This cannot be undone.`}>
                Erase inquiry
              </DeleteButton>
            </Card>
          )}

          <p className="text-xs text-muted">
            <Link href="/admin/inquiries" className="hover:underline">
              ← All inquiries
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
