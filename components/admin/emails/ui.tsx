"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, Loader2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { CampaignStatus, EmailMessage } from "@/lib/emails"

export const cardClass = "bg-white rounded-2xl border border-slate-200/80 shadow-xs"
/** The site has no monospace font of its own, so name the system ones. */
export const monoFont = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" }
export const primaryClass = "bg-[#0066ff] hover:bg-[#0052cc] text-white"

/*
 * The two writing screens. On a wide window they fill it below the 4rem top bar:
 * the fields scroll on their own, so the preview and the Send button stay put.
 * Narrower than that, it is one ordinary long page.
 */
export const editorPage = "mx-auto flex max-w-[1500px] flex-col gap-5 p-4 sm:p-6 xl:h-[calc(100dvh-4rem)]"
export const editorColumns = "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)]"
export const editorFields = "space-y-4 xl:-mx-1 xl:overflow-y-auto xl:px-1 xl:pb-1"

const PILL: Record<CampaignStatus | EmailMessage["status"], { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-700" },
  scheduled: { label: "Scheduled", className: "bg-amber-50 text-amber-800" },
  sending: { label: "Sending", className: "bg-blue-50 text-blue-700" },
  queued: { label: "Waiting", className: "bg-blue-50 text-blue-700" },
  sent: { label: "Sent", className: "bg-emerald-50 text-emerald-700" },
  failed: { label: "Failed", className: "bg-rose-50 text-rose-700" },
  skipped: { label: "Not sent", className: "bg-slate-100 text-slate-600" },
  cancelled: { label: "Stopped", className: "bg-slate-100 text-slate-600" },
}

export function StatusPill({ status }: { status: CampaignStatus | EmailMessage["status"] }) {
  const p = PILL[status]
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", p.className)}>
      {p.label}
    </span>
  )
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-[#0066ff]" /> {label}…
    </div>
  )
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center" role="alert">
      <AlertTriangle className="h-6 w-6 text-rose-600" />
      <p className="text-sm text-slate-700">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

/** A yes/no question that stays open, and busy, until its action has finished. */
export function Confirm({
  open,
  onOpenChange,
  title,
  description,
  action,
  destructive,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: React.ReactNode
  action: string
  destructive?: boolean
  onConfirm: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-sm text-slate-600">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            disabled={busy}
            className={destructive ? "bg-rose-600 hover:bg-rose-700 text-white" : primaryClass}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
                onOpenChange(false)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Asks before unsaved work is lost, whether by a link in the app or by closing the page. */
export function UnsavedGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter()
  const [leavingTo, setLeavingTo] = useState<string | null>(null)

  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    // The router has no hook for "about to leave", so links are caught before it sees them.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return
      e.preventDefault()
      e.stopPropagation()
      setLeavingTo(link.pathname + link.search)
    }
    window.addEventListener("beforeunload", onUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [dirty])

  return (
    <Confirm
      open={!!leavingTo}
      onOpenChange={(o) => !o && setLeavingTo(null)}
      title="Leave without saving?"
      description="Your latest changes here will be lost."
      action="Leave"
      destructive
      onConfirm={async () => router.push(leavingTo!)}
    />
  )
}
