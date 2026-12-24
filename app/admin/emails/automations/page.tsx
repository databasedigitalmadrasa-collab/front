"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { CategoryPicker } from "@/components/admin/emails/audience-picker"
import { Confirm, LoadError, Loading, cardClass, primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/hooks/use-toast"
import {
  type Category,
  type EmailAutomation,
  type EmailMeta,
  type EmailTemplate,
  type EmailTrigger,
  describeTrigger,
  emailsApi,
  formatTime,
  people,
} from "@/lib/emails"

type Editing = { row: EmailAutomation | null }

export default function AutomationsPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<EmailAutomation[] | null>(null)
  const [meta, setMeta] = useState<EmailMeta | null>(null)
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [enabling, setEnabling] = useState<{ row: EmailAutomation; due: number } | null>(null)
  const [deleting, setDeleting] = useState<EmailAutomation | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      const [a, m, t] = await Promise.all([emailsApi.automations(), emailsApi.meta(), emailsApi.templates()])
      setItems(a.items)
      setMeta(m)
      setTemplates(t.items)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const failed = (title: string, e: unknown) => toast({ title, description: (e as Error).message, variant: "destructive" })

  const toggle = async (row: EmailAutomation, on: boolean) => {
    setBusy(row.id)
    try {
      if (on) {
        // Say how many people it reaches straight away before it reaches them.
        setEnabling({ row, due: (await emailsApi.automationDue(row.id)).due })
      } else {
        await emailsApi.setAutomation(row.id, false)
        await load()
      }
    } catch (e) {
      failed(on ? "Could not turn it on" : "Could not turn it off", e)
    } finally {
      setBusy(null)
    }
  }

  if (error) return <LoadError message={error} onRetry={load} />
  if (!items || !meta) return <Loading label="Loading automations" />
  const trigger = (type: string) => meta.triggers.find((t) => t.type === type)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Each one sends a template on its own when something happens.</p>
        <Button variant="outline" onClick={() => setEditing({ row: null })}>
          <Plus className="h-4 w-4" /> New automation
        </Button>
      </div>

      <ul className={`${cardClass} divide-y divide-slate-100`}>
        {items.length === 0 && <li className="px-6 py-14 text-center text-sm text-slate-500">No automations yet.</li>}
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
            <Switch
              checked={!!a.enabled}
              disabled={busy === a.id}
              onCheckedChange={(on) => toggle(a, on)}
              aria-label={`${a.name}: ${a.enabled ? "on" : "off"}`}
              className="data-[state=checked]:bg-[#0066ff]"
            />
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-sm font-semibold text-slate-900">{a.name}</p>
              <p className="text-sm text-slate-600">{describeTrigger(trigger(a.trigger_type), a.amount)}</p>
              <p className="text-xs text-slate-500">
                Template:{" "}
                <Link href={`/admin/emails/templates/${a.template_id}`} className="font-medium text-[#0066ff] hover:underline">
                  {a.template_name}
                </Link>
              </p>
            </div>
            <div className="text-xs text-slate-500 sm:text-right">
              <p>{a.sent ? `${a.sent.toLocaleString("en-IN")} sent` : "None sent yet"}</p>
              {a.failed > 0 && <p className="text-rose-700">{a.failed} failed</p>}
              {a.last_sent_at && <p>Last {formatTime(a.last_sent_at)}</p>}
            </div>
            <div className="flex">
              <Button variant="ghost" size="icon" aria-label={`Edit ${a.name}`} onClick={() => setEditing({ row: a })}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${a.name}`} onClick={() => setDeleting(a)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <AutomationDialog
          key={editing.row?.id ?? "new"}
          row={editing.row}
          meta={meta}
          templates={templates}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      )}
      <Confirm
        open={!!enabling}
        onOpenChange={(o) => !o && setEnabling(null)}
        title={`Turn on “${enabling?.row.name}”?`}
        description={
          enabling && (
            <div className="space-y-2">
              <p>{describeTrigger(trigger(enabling.row.trigger_type), enabling.row.amount)}.</p>
              <p>
                {enabling.due > 0
                  ? `${people(enabling.due)} already ${enabling.due === 1 ? "matches" : "match"} and will get it within a minute.`
                  : "Nobody gets it right away. It starts with what happens from now on."}
              </p>
              {enabling.row.trigger_type === "account_created" && <p>It replaces the built-in welcome email, so nobody gets two.</p>}
            </div>
          )
        }
        action={enabling && enabling.due > 0 ? `Turn on and send to ${people(enabling.due)}` : "Turn on"}
        onConfirm={async () => {
          try {
            await emailsApi.setAutomation(enabling!.row.id, true)
            await load()
          } catch (e) {
            failed("Could not turn it on", e)
          }
        }}
      />
      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description="It stops sending. The template and the record of past emails stay."
        action="Delete automation"
        destructive
        onConfirm={async () => {
          try {
            await emailsApi.deleteAutomation(deleting!.id)
            await load()
          } catch (e) {
            failed("Could not delete it", e)
          }
        }}
      />
    </div>
  )
}

/** Minutes are awkward past an hour or two, so they are edited in the largest unit that fits. */
const UNITS = { minutes: 1, hours: 60, days: 1440 } as const
type Unit = keyof typeof UNITS

function splitAmount(amount: number, trigger: EmailTrigger): { count: number; unit: Unit } {
  if (trigger.unit === "days") return { count: amount, unit: "days" }
  if (amount && amount % 1440 === 0) return { count: amount / 1440, unit: "days" }
  if (amount && amount % 60 === 0) return { count: amount / 60, unit: "hours" }
  return { count: amount, unit: "minutes" }
}

function AutomationDialog({
  row,
  meta,
  templates,
  onClose,
  onSaved,
}: {
  row: EmailAutomation | null
  meta: EmailMeta
  templates: EmailTemplate[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const find = (type: string) => meta.triggers.find((t) => t.type === type) ?? meta.triggers[0]
  const [type, setType] = useState(row?.trigger_type ?? meta.triggers[0].type)
  const trigger = find(type)
  const [timing, setTiming] = useState(() => splitAmount(row?.amount ?? trigger.default_amount, trigger))
  const [name, setName] = useState(row?.name ?? "")
  const [templateId, setTemplateId] = useState(row ? String(row.template_id) : "")
  const [category, setCategory] = useState<Category>(row?.category ?? "service")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const amount = trigger.unit === "days" ? timing.count : timing.count * UNITS[timing.unit]
    const body = { name: name.trim() || trigger.label, trigger_type: type, amount, template_id: Number(templateId), category }
    try {
      if (row) await emailsApi.updateAutomation(row.id, body)
      else await emailsApi.createAutomation(body)
      await onSaved()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{row ? "Edit automation" : "New automation"}</DialogTitle>
            <DialogDescription>{row?.enabled ? "This one is on. Changes apply right away." : "It stays off until you turn it on."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="auto-trigger">When</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                setType(v)
                setTiming(splitAmount(find(v).default_amount, find(v)))
              }}
            >
              <SelectTrigger id="auto-trigger" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {meta.triggers.map((t) => (
                  <SelectItem key={t.type} value={t.type}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">Goes to: {trigger.audience.toLowerCase()}</p>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Timing</legend>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              {trigger.before}
              <Input
                type="number"
                min={0}
                required
                aria-label="How long"
                value={Number.isNaN(timing.count) ? "" : timing.count}
                onChange={(e) => setTiming({ ...timing, count: e.target.valueAsNumber })}
                className="w-20"
              />
              {trigger.unit === "days" ? (
                "days"
              ) : (
                <Select value={timing.unit} onValueChange={(u) => setTiming({ ...timing, unit: u as Unit })}>
                  <SelectTrigger aria-label="Unit" className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.keys(UNITS).map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {trigger.after}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="auto-template">Send this template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger id="auto-template" className="w-full">
                <SelectValue placeholder="Choose a template" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="auto-name">Name</Label>
            <Input id="auto-name" value={name} maxLength={120} placeholder={trigger.label} onChange={(e) => setName(e.target.value)} />
          </div>
          <CategoryPicker value={category} onChange={setCategory} />
          {error && (
            <p className="text-sm text-rose-700" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !templateId} className={primaryClass}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
