"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { getCurrentAdmin } from "@/lib/auth"
import { type Category, type EmailContent, emailsApi, people } from "@/lib/emails"

export function TestDialog({
  open,
  onOpenChange,
  content,
  category,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  content: EmailContent
  category: Category
}) {
  const { toast } = useToast()
  const [to, setTo] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setTo((t) => t || getCurrentAdmin()?.email || "")
  }, [open])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await emailsApi.test(content, category, to.trim())
      toast({ title: "Test sent", description: `Check the inbox of ${to.trim()}.` })
      onOpenChange(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={send} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Send a test</DialogTitle>
            <DialogDescription>One real email, with made-up details in place of a student’s.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="test-to">Send it to</Label>
            <Input id="test-to" type="email" required value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {error && (
            <p className="text-sm text-rose-700" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className={primaryClass}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send test
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** `YYYY-MM-DDTHH:MM` in this computer's time zone, which is what the input speaks. */
function localInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function SendDialog({
  open,
  onOpenChange,
  recipients,
  subject,
  onSend,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  recipients: number
  subject: string
  /** Rejects with the message to show. */
  onSend: (scheduledAt?: string) => Promise<void>
}) {
  const [when, setWhen] = useState<"now" | "later">("now")
  const [at, setAt] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setWhen("now")
    // Tomorrow at the next whole hour: a sensible time to start from.
    const d = new Date(Date.now() + 24 * 3600_000)
    d.setMinutes(0, 0, 0)
    setAt(localInput(d))
  }, [open])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSend(when === "later" ? new Date(at).toISOString() : undefined)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
      return
    }
    setBusy(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Send to {people(recipients)}</DialogTitle>
            <DialogDescription dir="auto">“{subject}”</DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2">
            <legend className="sr-only">When</legend>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="radio" name="when" checked={when === "now"} onChange={() => setWhen("now")} className="accent-[#0066ff]" />
              Send now. It cannot be taken back once it goes out.
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="radio" name="when" checked={when === "later"} onChange={() => setWhen("later")} className="accent-[#0066ff]" />
              Schedule for later
            </label>
          </fieldset>
          {when === "later" && (
            <div className="space-y-1.5">
              <Label htmlFor="send-at">Date and time</Label>
              <Input
                id="send-at"
                type="datetime-local"
                required
                value={at}
                min={localInput(new Date())}
                onChange={(e) => setAt(e.target.value)}
                className="w-60"
              />
              <p className="text-xs text-slate-500">In your computer’s time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
            </div>
          )}
          {error && (
            <p className="text-sm text-rose-700" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className={primaryClass}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {when === "now" ? "Send now" : "Schedule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
