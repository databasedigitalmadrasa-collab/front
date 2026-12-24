"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Copy, RotateCcw, Square } from "lucide-react"
import { EmailPreview } from "@/components/admin/emails/email-preview"
import { MessageTable } from "@/components/admin/emails/message-table"
import { Confirm, LoadError, Loading, StatusPill, cardClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { type Campaign, type EmailMeta, emailsApi, formatTime, people } from "@/lib/emails"

export default function EmailDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()
  const [email, setEmail] = useState<Campaign | null>(null)
  const [meta, setMeta] = useState<EmailMeta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await emailsApi.campaign(id)
      if (r.data.status === "draft") {
        router.replace(`/admin/emails/compose?id=${r.data.id}`)
        return
      }
      setEmail((old) => (old && JSON.stringify(old) === JSON.stringify(r.data) ? old : r.data))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id, router])

  useEffect(() => {
    load()
    emailsApi.meta().then(setMeta, () => {})
  }, [load])

  const status = email?.status
  useEffect(() => {
    if (status !== "sending" && status !== "scheduled") return
    const t = setInterval(load, status === "sending" ? 2500 : 20_000)
    return () => clearInterval(t)
  }, [status, load])

  const act = async (what: string, run: () => Promise<{ data: Campaign }>) => {
    try {
      const r = await run()
      if (r.data.status === "draft") router.push(`/admin/emails/compose?id=${r.data.id}`)
      else setEmail(r.data)
    } catch (e) {
      toast({ title: `Could not ${what}`, description: (e as Error).message, variant: "destructive" })
    }
  }

  if (error && !email) return <LoadError message={error} onRetry={load} />
  if (!email) return <Loading label="Opening the email" />

  const done = email.total - email.waiting
  const counts = [
    { label: "Sent", value: email.sent },
    { label: "Waiting", value: email.waiting },
    { label: "Failed", value: email.failed },
    { label: "Not sent", value: email.skipped },
  ]

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon">
          <Link href="/admin/emails" aria-label="Back to emails">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="mr-auto min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-900" dir="auto">
              {email.subject}
            </h1>
            <StatusPill status={email.status} />
          </div>
          <p className="text-xs text-slate-500">
            {email.audience_label}
            {email.status === "scheduled" && ` · Goes out ${formatTime(email.scheduled_at)}`}
            {email.finished_at && ` · Finished ${formatTime(email.finished_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {email.failed > 0 && (
            <Button variant="outline" onClick={() => act("try again", () => emailsApi.retryCampaign(email.id))}>
              <RotateCcw className="h-4 w-4" /> Try failed again
            </Button>
          )}
          {email.status === "scheduled" && (
            <Button variant="outline" onClick={() => act("change it", () => emailsApi.cancelCampaign(email.id))}>
              Unschedule and edit
            </Button>
          )}
          {email.status === "sending" && (
            <Button variant="outline" onClick={() => setStopping(true)}>
              <Square className="h-4 w-4" /> Stop sending
            </Button>
          )}
          <Button variant="outline" onClick={() => act("copy it", () => emailsApi.duplicateCampaign(email.id))}>
            <Copy className="h-4 w-4" /> Copy to a new draft
          </Button>
        </div>
      </header>

      {email.status !== "scheduled" && (
        <section className={`${cardClass} p-5`}>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {counts.map((c) => (
              <div key={c.label}>
                <dt className="text-xs font-medium text-slate-500">{c.label}</dt>
                <dd className="text-2xl font-bold text-slate-900">{c.value.toLocaleString("en-IN")}</dd>
              </div>
            ))}
          </dl>
          {email.status === "sending" && (
            <div
              className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label="Sending"
              aria-valuemin={0}
              aria-valuemax={email.total}
              aria-valuenow={done}
            >
              <div className="h-full bg-[#0066ff] transition-[width]" style={{ width: `${email.total ? (done / email.total) * 100 : 0}%` }} />
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {email.status === "scheduled" ? (
          <p className={`${cardClass} p-5 text-sm text-slate-600`}>
            The list of people is worked out when it goes out, so anyone who joins “{email.audience_label}” before then is included.
          </p>
        ) : (
          <MessageTable campaignId={email.id} refresh={`${email.status}:${email.waiting}`} />
        )}
        <EmailPreview content={email} category={email.category} fromName={meta?.settings.from_name ?? "…"} className="h-[640px]" />
      </div>

      <Confirm
        open={stopping}
        onOpenChange={setStopping}
        title="Stop sending?"
        description={`${people(email.sent)} already got it. Everyone still waiting will not.`}
        action="Stop sending"
        destructive
        onConfirm={() => act("stop it", () => emailsApi.cancelCampaign(email.id))}
      />
    </div>
  )
}
