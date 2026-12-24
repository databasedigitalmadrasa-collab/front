"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { ColourField } from "@/components/admin/emails/email-editor"
import { LoadError, Loading, cardClass, primaryClass } from "@/components/admin/emails/ui"
import { MediaSelectorModal } from "@/components/admin/media-selector-modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { type EmailMeta, type EmailSettings, emailsApi } from "@/lib/emails"

export default function EmailSettingsPage() {
  const { toast } = useToast()
  const [meta, setMeta] = useState<EmailMeta | null>(null)
  const [form, setForm] = useState<EmailSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)

  const load = useCallback(async () => {
    try {
      const m = await emailsApi.meta()
      setMeta(m)
      setForm(m.settings)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (error) return <LoadError message={error} onRetry={load} />
  if (!meta || !form) return <Loading label="Loading settings" />
  const set = (patch: Partial<EmailSettings>) => setForm({ ...form, ...patch })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      setForm((await emailsApi.saveSettings(form)).settings)
      toast({ title: "Settings saved" })
    } catch (err) {
      toast({ title: "Could not save the settings", description: (err as Error).message, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className={`${cardClass} max-w-2xl space-y-6 p-6`}>
      {!meta.connected && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          Email sending is not connected to the API yet, so nothing can be sent.
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="from-name">Sender name</Label>
        <Input id="from-name" required maxLength={80} value={form.from_name} onChange={(e) => set({ from_name: e.target.value })} />
        <p className="text-xs text-slate-500">
          Sent from {meta.from_address}. The address is fixed because its domain is the one set up with Cloudflare.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reply-to">Replies go to</Label>
        <Input id="reply-to" type="email" required value={form.reply_to} onChange={(e) => set({ reply_to: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="logo">Logo</Label>
        <div className="flex items-center gap-3">
          {form.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.logo_url} alt="" className="h-10 w-10 rounded-lg border border-slate-200 object-contain" />
          )}
          <Input id="logo" type="url" value={form.logo_url} placeholder="https://" onChange={(e) => set({ logo_url: e.target.value })} />
          <Button type="button" variant="outline" onClick={() => setPicking(true)}>
            Choose image
          </Button>
        </div>
        <p className="text-xs text-slate-500">Shown small at the top of every email. A square image works best.</p>
      </div>
      <ColourField label="Colour for new emails" value={form.brand_color} onChange={(brand_color) => set({ brand_color })} />
      <div className="space-y-1.5">
        <Label htmlFor="footer">Footer</Label>
        <Textarea id="footer" rows={3} value={form.footer_text} maxLength={1000} onChange={(e) => set({ footer_text: e.target.value })} />
        <p className="text-xs text-slate-500">
          Appears under every email. Include your postal address: several countries require one on announcements.
        </p>
      </div>
      <Button type="submit" disabled={busy} className={primaryClass}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save settings
      </Button>
      <MediaSelectorModal
        isOpen={picking}
        onClose={() => setPicking(false)}
        bucket="static"
        filterType="image"
        onSelect={(url) => {
          set({ logo_url: url })
          setPicking(false)
        }}
      />
    </form>
  )
}
