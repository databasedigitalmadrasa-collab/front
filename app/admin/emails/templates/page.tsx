"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Copy, MoreHorizontal, Plus, Send, Trash2 } from "lucide-react"
import { Confirm, LoadError, Loading, cardClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { type EmailTemplate, emailsApi } from "@/lib/emails"

/** Emails are laid out at this width, so text wraps in the thumbnail as it does in an inbox. */
const EMAIL_WIDTH = 640

/** A real render of the template, shrunk to however wide its card is. */
function Thumbnail({ html }: { html: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / EMAIL_WIDTH))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  return (
    <div ref={box} className="relative h-52 overflow-hidden border-b border-slate-200/80 bg-slate-100" aria-hidden="true">
      {scale > 0 && (
        <iframe
          title=""
          tabIndex={-1}
          sandbox=""
          loading="lazy"
          srcDoc={html}
          className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left border-0"
          style={{ width: EMAIL_WIDTH, height: 208 / scale, transform: `scale(${scale})` }}
        />
      )}
    </div>
  )
}

export default function TemplatesPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [items, setItems] = useState<EmailTemplate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null)

  const load = useCallback(async () => {
    try {
      setItems((await emailsApi.templates()).items)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const duplicate = async (t: EmailTemplate) => {
    try {
      const r = await emailsApi.duplicateTemplate(t.id)
      router.push(`/admin/emails/templates/${r.data.id}`)
    } catch (e) {
      toast({ title: "Could not copy the template", description: (e as Error).message, variant: "destructive" })
    }
  }

  if (error) return <LoadError message={error} onRetry={load} />
  if (!items) return <Loading label="Loading templates" />

  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <li>
          <Link
            href="/admin/emails/templates/new"
            className="flex h-full min-h-72 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 hover:border-[#0066ff] hover:text-[#0066ff]"
          >
            <Plus className="h-6 w-6" /> New template
          </Link>
        </li>
        {items.map((t) => (
          <li key={t.id} className={`${cardClass} relative flex flex-col overflow-hidden focus-within:ring-2 focus-within:ring-[#0066ff]/40 hover:border-slate-300`}>
            <Thumbnail html={t.preview_html ?? ""} />
            <div className="flex items-start gap-1 p-4 pr-2">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/emails/templates/${t.id}`} className="block truncate text-sm font-bold text-slate-900 outline-none after:absolute after:inset-0">
                  {t.name}
                </Link>
                <p className="truncate text-xs text-slate-500" dir="auto">
                  {t.subject || "No subject"}
                </p>
                {t.used_by && <p className="mt-1 truncate text-xs text-slate-600">Used by: {t.used_by}</p>}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative z-10" aria-label={`More for ${t.name}`}>
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => router.push(`/admin/emails/compose?template=${t.id}`)}>
                    <Send className="h-4 w-4" /> Write an email with it
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => duplicate(t)}>
                    <Copy className="h-4 w-4" /> Copy
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDeleting(t)} className="text-rose-700 focus:text-rose-700">
                    <Trash2 className="h-4 w-4" /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </li>
        ))}
      </ul>
      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description="Emails already sent with it are not affected."
        action="Delete template"
        destructive
        onConfirm={async () => {
          try {
            await emailsApi.deleteTemplate(deleting!.id)
            await load()
          } catch (e) {
            toast({ title: "Could not delete the template", description: (e as Error).message, variant: "destructive" })
          }
        }}
      />
    </>
  )
}
