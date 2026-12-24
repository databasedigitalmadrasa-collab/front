"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Loader2, Send } from "lucide-react"
import { AudiencePicker, type AudienceSize } from "@/components/admin/emails/audience-picker"
import { EmailEditor } from "@/components/admin/emails/email-editor"
import { EmailPreview } from "@/components/admin/emails/email-preview"
import { SendDialog, TestDialog } from "@/components/admin/emails/send-dialogs"
import { Confirm, LoadError, Loading, UnsavedGuard, cardClass, editorColumns, editorFields, editorPage, primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import {
  type Audience,
  type Category,
  type EmailContent,
  type EmailMeta,
  type EmailTemplate,
  blankContent,
  chosenPeople,
  contentOf,
  emailsApi,
  formatTime,
  people,
} from "@/lib/emails"

interface Draft {
  content: EmailContent
  audience: Audience
  category: Category
}

function Compose() {
  const router = useRouter()
  const params = useSearchParams()
  const { toast } = useToast()

  const [id, setId] = useState<number | null>(null)
  const [meta, setMeta] = useState<EmailMeta | null>(null)
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [size, setSize] = useState<AudienceSize | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [sending, setSending] = useState(false)
  const [replaceWith, setReplaceWith] = useState<EmailTemplate | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  /** What was last saved, to know whether leaving would lose anything. */
  const saved = useRef("")

  const load = useCallback(async () => {
    setError(null)
    try {
      const existing = params.get("id")
      const [m, t, c] = await Promise.all([
        emailsApi.meta(),
        emailsApi.templates(),
        existing ? emailsApi.campaign(existing) : null,
      ])
      if (c && c.data.status !== "draft") {
        router.replace(`/admin/emails/${c.data.id}`)
        return
      }
      setMeta(m)
      setTemplates(t.items)
      let next: Draft
      if (c) {
        next = { content: contentOf(c.data), audience: c.data.audience, category: c.data.category }
        setId(c.data.id)
        setSavedAt(c.data.updated_at)
      } else {
        const start = t.items.find((x) => String(x.id) === params.get("template"))
        // From the Users page: the chosen people wait in the tab's storage,
        // because hundreds of ids do not fit in an address. If they are ever
        // missing, nobody is chosen: it must not turn into an email to everyone.
        let audience: Audience = { type: "students" }
        if (params.get("to") === "chosen") {
          audience = { type: "users", user_ids: chosenPeople() }
        }
        next = {
          content: start ? contentOf(start) : blankContent(m.settings.brand_color),
          audience,
          category: "announcement",
        }
      }
      saved.current = JSON.stringify(next)
      setDraft(next)
    } catch (e) {
      setError((e as Error).message)
    }
    // Only on arrival: saving puts ?id= in the address and must not reload over typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const dirty = useMemo(() => !!draft && JSON.stringify(draft) !== saved.current, [draft, savedAt])

  const setContent = useCallback((content: EmailContent) => setDraft((d) => d && { ...d, content }), [])
  const setAudience = useCallback((audience: Audience) => setDraft((d) => d && { ...d, audience }), [])

  /** Saves and returns the id. Throws with the message to show. */
  const save = async (): Promise<number> => {
    const now = draft!
    const body = { ...now.content, audience: now.audience, category: now.category }
    const r = id ? await emailsApi.updateCampaign(id, body) : await emailsApi.createCampaign(body)
    saved.current = JSON.stringify(now)
    setId(r.data.id)
    setSavedAt(r.data.updated_at)
    if (!id) window.history.replaceState(null, "", `/admin/emails/compose?id=${r.data.id}`)
    return r.data.id
  }

  const saveDraft = async () => {
    setSaving(true)
    try {
      await save()
      toast({ title: "Draft saved" })
    } catch (e) {
      toast({ title: "Could not save the draft", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  if (error) return <LoadError message={error} onRetry={load} />
  if (!meta || !draft) return <Loading label="Opening the email" />

  const applyTemplate = (t: EmailTemplate) => setContent(contentOf(t))
  const written = JSON.stringify(draft.content) !== JSON.stringify(blankContent(meta.settings.brand_color))
  const blocked = problem ?? (size && size.recipients === 0 ? "Choose someone to send it to" : null)

  return (
    <div className={editorPage}>
      <UnsavedGuard dirty={dirty} />
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon">
          <Link href="/admin/emails" aria-label="Back to emails">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="mr-auto">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{id ? "Edit email" : "New email"}</h1>
          <p className="text-xs text-slate-500">{dirty ? "Not saved yet" : savedAt ? `Draft saved ${formatTime(savedAt)}` : "Nothing is sent until you press Send"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={saveDraft} disabled={saving || !dirty}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save draft
          </Button>
          <Button variant="outline" onClick={() => setTesting(true)} disabled={!!problem}>
            Send a test
          </Button>
          <Button className={primaryClass} disabled={!!blocked || !size} onClick={() => setSending(true)}>
            <Send className="h-4 w-4" /> {size?.recipients ? `Send to ${people(size.recipients)}` : "Send"}
          </Button>
        </div>
      </header>
      {blocked && <p className="text-sm text-amber-800 sm:text-right">Before you can send: {blocked}.</p>}

      <div className={editorColumns}>
        <div className={editorFields}>
          <section className={`${cardClass} p-5`}>
            <AudiencePicker
              value={draft.audience}
              onChange={setAudience}
              category={draft.category}
              onCategoryChange={(category) => setDraft({ ...draft, category })}
              meta={meta}
              size={size}
              onSize={setSize}
            />
          </section>
          <section className={`${cardClass} flex flex-wrap items-end gap-3 p-5`}>
            <div className="space-y-1.5">
              <Label htmlFor="template" className="text-xs font-semibold text-slate-700">
                Start from a template
              </Label>
              {/* An action, not a setting: it copies the template in and forgets it. */}
              <Select
                value=""
                onValueChange={(v) => {
                  const t = templates.find((x) => String(x.id) === v)
                  if (!t) return
                  if (written) setReplaceWith(t)
                  else applyTemplate(t)
                }}
              >
                <SelectTrigger id="template" className="w-72">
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
            <p className="pb-2 text-xs text-slate-500">Your changes here do not affect the template.</p>
          </section>
          <EmailEditor value={draft.content} onChange={setContent} variables={meta.variables} category={draft.category} />
        </div>
        <EmailPreview
          content={draft.content}
          category={draft.category}
          fromName={`${meta.settings.from_name} <${meta.from_address}>`}
          onProblem={setProblem}
          className="h-[720px] xl:h-full"
        />
      </div>

      <TestDialog open={testing} onOpenChange={setTesting} content={draft.content} category={draft.category} />
      <SendDialog
        open={sending}
        onOpenChange={setSending}
        recipients={size?.recipients ?? 0}
        subject={draft.content.subject}
        onSend={async (at) => {
          // Always save first: what is on screen is what must be sent.
          const saveId = await save()
          await emailsApi.sendCampaign(saveId, at)
          toast({ title: at ? "Email scheduled" : "Sending now" })
          router.push(`/admin/emails/${saveId}`)
        }}
      />
      <Confirm
        open={!!replaceWith}
        onOpenChange={(o) => !o && setReplaceWith(null)}
        title={`Use “${replaceWith?.name}”?`}
        description="It replaces the subject and content you have here."
        action="Use template"
        onConfirm={async () => applyTemplate(replaceWith!)}
      />
    </div>
  )
}

export default function ComposePage() {
  return (
    <Suspense fallback={<Loading label="Opening the email" />}>
      <Compose />
    </Suspense>
  )
}
