"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Monitor, Smartphone } from "lucide-react"
import { type Category, type EmailContent, type EmailPreview as Preview, emailsApi } from "@/lib/emails"
import { cn } from "@/lib/utils"

/**
 * The email as it will arrive, with made-up details filled in.
 *
 * The frame is fully sandboxed: custom HTML is written by an admin, but it has
 * no business running scripts next to an admin's session.
 */
export function EmailPreview({
  content,
  category,
  fromName,
  onProblem,
  className,
}: {
  content: EmailContent
  category: Category
  fromName: string
  onProblem?: (problem: string | null) => void
  className?: string
}) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [phone, setPhone] = useState(false)
  const latest = useRef(0)
  const report = useRef(onProblem)
  report.current = onProblem

  useEffect(() => {
    const mine = ++latest.current
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const next = await emailsApi.preview(content, category)
        // A slower, older answer must not overwrite a newer one.
        if (mine !== latest.current) return
        setPreview(next)
        setError(null)
        report.current?.(next.problem)
      } catch (e) {
        if (mine === latest.current) setError((e as Error).message)
      } finally {
        if (mine === latest.current) setLoading(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [content, category])

  const toggle = (on: boolean) =>
    cn("inline-flex h-7 w-8 items-center justify-center rounded-md", on ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-900")

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-500">From {fromName}</p>
          <p className="truncate text-sm font-semibold text-slate-900" dir="auto">
            {preview?.subject || "No subject yet"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Updating preview" />}
          <div className="flex rounded-lg bg-slate-100 p-0.5">
            <button type="button" className={toggle(!phone)} aria-pressed={!phone} aria-label="Computer width" onClick={() => setPhone(false)}>
              <Monitor className="h-4 w-4" />
            </button>
            <button type="button" className={toggle(phone)} aria-pressed={phone} aria-label="Phone width" onClick={() => setPhone(true)}>
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      {error && (
        <p className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700" role="alert">
          {error}
        </p>
      )}
      <div className="flex min-h-0 flex-1 justify-center bg-slate-100">
        <iframe
          title="Email preview"
          sandbox=""
          srcDoc={preview?.html ?? ""}
          className="h-full border-0 bg-white transition-[width]"
          style={{ width: phone ? 375 : "100%" }}
        />
      </div>
    </div>
  )
}
