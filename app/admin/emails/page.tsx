"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Copy, MoreHorizontal, Trash2 } from "lucide-react"
import { Confirm, LoadError, Loading, StatusPill, cardClass, primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { type CampaignSummary, emailsApi, formatTime, people } from "@/lib/emails"

type Stats = Awaited<ReturnType<typeof emailsApi.stats>>["data"]

function progress(c: CampaignSummary): string {
  if (c.status === "draft") return `Edited ${formatTime(c.updated_at)}`
  if (c.status === "scheduled") return `Goes out ${formatTime(c.scheduled_at)}`
  if (c.status === "sending") return `${c.sent} of ${c.total} sent`
  const failed = c.failed ? `, ${c.failed} failed` : ""
  return `Sent to ${people(c.sent)}${failed} · ${formatTime(c.finished_at)}`
}

export default function EmailsPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [items, setItems] = useState<CampaignSummary[] | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<CampaignSummary | null>(null)

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([emailsApi.campaigns(), emailsApi.stats()])
      setItems(c.items)
      setStats(s.data)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const sending = items?.some((c) => c.status === "sending")
  useEffect(() => {
    if (!sending) return
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [sending, load])

  const duplicate = async (c: CampaignSummary) => {
    try {
      const r = await emailsApi.duplicateCampaign(c.id)
      router.push(`/admin/emails/compose?id=${r.data.id}`)
    } catch (e) {
      toast({ title: "Could not copy the email", description: (e as Error).message, variant: "destructive" })
    }
  }

  if (error) return <LoadError message={error} onRetry={load} />
  if (!items || !stats) return <Loading label="Loading emails" />

  const tiles = [
    { label: "Sent in the last 30 days", value: stats.sent_30d },
    { label: "Failed in the last 30 days", value: stats.failed_30d },
    { label: "Automations on", value: stats.automations_on },
    { label: "Unsubscribed", value: stats.unsubscribed },
  ]

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={`${cardClass} p-4 sm:p-5`}>
            <dt className="text-xs font-medium text-slate-500">{t.label}</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900">{t.value.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>

      {items.length === 0 ? (
        <div className={`${cardClass} px-6 py-14 text-center`}>
          <h2 className="text-base font-bold text-slate-900">No emails yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">Write to one student, a plan or everyone. Start from a template or a blank page.</p>
          <Button asChild className={`${primaryClass} mt-5`}>
            <Link href="/admin/emails/compose">Write an email</Link>
          </Button>
        </div>
      ) : (
        <ul className={`${cardClass} divide-y divide-slate-100`}>
          {items.map((c) => (
            <li key={c.id} className="flex items-center gap-2 pr-3">
              <Link
                href={c.status === "draft" ? `/admin/emails/compose?id=${c.id}` : `/admin/emails/${c.id}`}
                className="flex min-w-0 flex-1 flex-col gap-1 px-5 py-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900" dir="auto">
                    {c.subject || "No subject"}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {c.audience_label} · {progress(c)}
                  </span>
                </span>
                <span>
                  <StatusPill status={c.status} />
                </span>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={`More for ${c.subject || "this email"}`}>
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => duplicate(c)}>
                    <Copy className="h-4 w-4" /> Copy to a new draft
                  </DropdownMenuItem>
                  {c.status === "draft" && (
                    <DropdownMenuItem onSelect={() => setDeleting(c)} className="text-rose-700 focus:text-rose-700">
                      <Trash2 className="h-4 w-4" /> Delete draft
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this draft?"
        description={`“${deleting?.subject || "No subject"}” will be gone for good.`}
        action="Delete draft"
        destructive
        onConfirm={async () => {
          try {
            await emailsApi.deleteCampaign(deleting!.id)
            await load()
          } catch (e) {
            toast({ title: "Could not delete the draft", description: (e as Error).message, variant: "destructive" })
          }
        }}
      />
    </div>
  )
}
