"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Loader2 } from "lucide-react"
import { EmailEditor } from "@/components/admin/emails/email-editor"
import { EmailPreview } from "@/components/admin/emails/email-preview"
import { TestDialog } from "@/components/admin/emails/send-dialogs"
import { LoadError, Loading, UnsavedGuard, cardClass, editorColumns, editorFields, editorPage, primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { type EmailAutomation, type EmailContent, type EmailMeta, blankContent, contentOf, emailsApi } from "@/lib/emails"

export default function TemplateEditorPage() {
  const params = useParams<{ id: string }>()
  const { toast } = useToast()
  const [id, setId] = useState<number | null>(null)
  const [meta, setMeta] = useState<EmailMeta | null>(null)
  const [users, setUsers] = useState<EmailAutomation[]>([])
  const [name, setName] = useState("")
  const [content, setContent] = useState<EmailContent | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const saved = useRef("")
  const [, setSaves] = useState(0)

  const load = useCallback(async () => {
    setError(null)
    try {
      const isNew = params.id === "new"
      const [m, a, t] = await Promise.all([emailsApi.meta(), emailsApi.automations(), isNew ? null : emailsApi.template(params.id)])
      const start = t ? contentOf(t.data) : blankContent(m.settings.brand_color)
      setMeta(m)
      setId(t?.data.id ?? null)
      setName(t?.data.name ?? "")
      setUsers(t ? a.items.filter((x) => x.template_id === t.data.id) : [])
      saved.current = JSON.stringify([t?.data.name ?? "", start])
      setContent(start)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [params.id])

  useEffect(() => {
    load()
  }, [load])

  // A template an automation uses can name what that automation knows, such as
  // the class title. One nobody uses yet is offered everything.
  const variables = useMemo(() => {
    if (!meta) return []
    const from = users.length ? meta.triggers.filter((t) => users.some((u) => u.trigger_type === t.type)) : meta.triggers
    const all = [...meta.variables, ...from.flatMap((t) => t.variables)]
    return all.filter((v, i) => all.findIndex((x) => x.name === v.name) === i)
  }, [meta, users])

  const dirty = !!content && JSON.stringify([name, content]) !== saved.current

  if (error) return <LoadError message={error} onRetry={load} />
  if (!meta || !content) return <Loading label="Opening the template" />

  const category = users.some((u) => u.category === "announcement") ? "announcement" : "service"

  const save = async () => {
    setSaving(true)
    try {
      const body = { ...content, name }
      const r = id ? await emailsApi.updateTemplate(id, body) : await emailsApi.createTemplate(body)
      saved.current = JSON.stringify([name, content])
      setSaves((n) => n + 1)
      if (!id) {
        setId(r.data.id)
        window.history.replaceState(null, "", `/admin/emails/templates/${r.data.id}`)
      }
      toast({ title: "Template saved" })
    } catch (e) {
      toast({ title: "Could not save the template", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const live = users.filter((u) => u.enabled)

  return (
    <div className={editorPage}>
      <UnsavedGuard dirty={dirty} />
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon">
          <Link href="/admin/emails/templates" aria-label="Back to templates">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="mr-auto">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{id ? "Edit template" : "New template"}</h1>
          <p className="text-xs text-slate-500">
            {live.length
              ? `In use by ${live.map((u) => `“${u.name}”`).join(" and ")}. Changes apply to the next email it sends.`
              : dirty
                ? "Not saved yet"
                : id
                  ? "Saved"
                  : "Give it a name to save it"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setTesting(true)} disabled={!!problem}>
            Send a test
          </Button>
          <Button className={primaryClass} onClick={save} disabled={saving || !dirty || !name.trim()}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save template
          </Button>
        </div>
      </header>

      <div className={editorColumns}>
        <div className={editorFields}>
          <section className={`${cardClass} space-y-1.5 p-5`}>
            <Label htmlFor="template-name" className="text-xs font-semibold text-slate-700">
              Template name
            </Label>
            <Input id="template-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            <p className="text-xs text-slate-500">Only admins see this.</p>
          </section>
          <EmailEditor value={content} onChange={setContent} variables={variables} category={category} />
        </div>
        <EmailPreview
          content={content}
          category={category}
          fromName={`${meta.settings.from_name} <${meta.from_address}>`}
          onProblem={setProblem}
          className="h-[720px] xl:h-full"
        />
      </div>
      <TestDialog open={testing} onOpenChange={setTesting} content={content} category={category} />
    </div>
  )
}
