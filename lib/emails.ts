/**
 * Types and calls for the admin's email screens (dm-api `/emails`).
 *
 * The email itself is only ever rendered by the API: `previewEmail` returns the
 * same HTML a student would get, so there is no second renderer here to keep
 * in step.
 */
import { dmApi } from "./dm-api"

export type Align = "left" | "center" | "right"

export type EmailBlock =
  | { type: "heading"; text: string; align?: Align; size?: "lg" | "md" }
  | { type: "text"; text: string; align?: Align; muted?: boolean }
  | { type: "button"; label: string; url: string; align?: Align }
  | { type: "image"; url: string; alt?: string; link?: string; width?: number }
  | { type: "details"; rows: { label: string; value: string }[] }
  | { type: "divider" }
  | { type: "spacer"; height?: number }

export type BlockType = EmailBlock["type"]

export interface EmailTheme {
  accent: string
  background: string
  surface: string
  text: string
  font: "sans" | "serif" | "rounded"
  header: "logo" | "banner" | "none"
  corners: "rounded" | "square"
}

export interface EmailContent {
  subject: string
  preheader: string
  mode: "blocks" | "html"
  design: { theme: EmailTheme; blocks: EmailBlock[] }
  html: string
}

export type Category = "announcement" | "service"

export type Audience =
  | { type: "everyone" | "students" | "subscribed" | "not_subscribed" | "affiliates" }
  | { type: "plan"; plan_id: number }
  | { type: "inactive"; days: number }
  | { type: "users"; user_ids: number[] }

export interface EmailVariable {
  name: string
  label: string
  sample: string
}

export interface EmailTrigger {
  type: string
  label: string
  before: string
  after: string
  unit: "minutes" | "days"
  min: number
  max: number
  default_amount: number
  audience: string
  variables: EmailVariable[]
}

export interface EmailSettings {
  from_name: string
  reply_to: string
  logo_url: string
  brand_color: string
  footer_text: string
}

export interface EmailMeta {
  settings: EmailSettings
  from_address: string
  connected: boolean
  variables: EmailVariable[]
  triggers: EmailTrigger[]
  plans: { id: number; title: string; members: number }[]
}

export interface EmailTemplate extends EmailContent {
  id: number
  name: string
  updated_at: string
  used_by?: string | null
  preview_html?: string
}

export type CampaignStatus = "draft" | "scheduled" | "sending" | "sent" | "cancelled"

export interface CampaignSummary {
  id: number
  subject: string
  category: Category
  audience: Audience
  audience_label: string
  status: CampaignStatus
  scheduled_at: string | null
  finished_at: string | null
  created_at: string
  updated_at: string
  total: number
  sent: number
  failed: number
  skipped: number
  waiting: number
}

export type Campaign = CampaignSummary & EmailContent

export interface EmailAutomation {
  id: number
  name: string
  trigger_type: string
  amount: number
  template_id: number
  template_name: string
  template_subject: string
  category: Category
  enabled: number
  sent: number
  failed: number
  last_sent_at: string | null
}

export interface EmailMessage {
  id: number
  campaign_id: number | null
  automation_id: number | null
  automation_name: string | null
  to_email: string
  to_name: string | null
  subject: string | null
  status: "queued" | "sending" | "sent" | "failed" | "skipped" | "cancelled"
  error: string | null
  sent_at: string | null
  created_at: string
}

export interface Person {
  id: number
  full_name: string
  email: string
}

/** Every call resolves to the body, or throws with the API's own message. */
async function unwrap<T>(call: Promise<{ ok: boolean; data: unknown; error: string | null }>): Promise<T> {
  const r = await call
  if (!r.ok) throw new Error(r.error || "Something went wrong. Please try again.")
  return r.data as T
}

const get = <T,>(path: string) => unwrap<T>(dmApi.get(`/emails${path}`, { principal: "admin", cache: "no-store" }))
const post = <T,>(path: string, body: unknown = {}) => unwrap<T>(dmApi.post(`/emails${path}`, body, { principal: "admin" }))
const put = <T,>(path: string, body: unknown) => unwrap<T>(dmApi.put(`/emails${path}`, body, { principal: "admin" }))
const del = (path: string) => unwrap<unknown>(dmApi.delete(`/emails${path}`, { principal: "admin" }))

type Item<T> = { data: T }
type Items<T> = { items: T[] }

export interface EmailPreview {
  subject: string
  html: string
  text: string
  problem: string | null
}

export const emailsApi = {
  meta: () => get<EmailMeta>("/meta"),
  stats: () =>
    get<Item<{ sent_30d: number; failed_30d: number; waiting: number; unsubscribed: number; automations_on: number }>>("/stats"),
  saveSettings: (s: EmailSettings) => put<{ settings: EmailSettings }>("/settings", s),

  preview: (c: EmailContent, category: Category, source = false) => post<EmailPreview>("/preview", { ...c, category, source }),
  test: (c: EmailContent, category: Category, to: string) => post<unknown>("/test", { ...c, category, to }),

  audience: (audience: Audience, category: Category) =>
    post<{ total: number; skipped: number; recipients: number }>("/audience", { audience, category }),
  people: (q: string) => get<Items<Person>>(`/people?q=${encodeURIComponent(q)}`),
  peopleByIds: (ids: number[]) => get<Items<Person>>(`/people?ids=${ids.join(",")}`),

  templates: () => get<Items<EmailTemplate>>("/templates"),
  template: (id: number | string) => get<Item<EmailTemplate>>(`/templates/${id}`),
  createTemplate: (t: EmailContent & { name: string }) => post<Item<EmailTemplate>>("/templates", t),
  updateTemplate: (id: number, t: EmailContent & { name: string }) => put<Item<EmailTemplate>>(`/templates/${id}`, t),
  duplicateTemplate: (id: number) => post<Item<EmailTemplate>>(`/templates/${id}/duplicate`),
  deleteTemplate: (id: number) => del(`/templates/${id}`),

  campaigns: () => get<Items<CampaignSummary>>("/campaigns?limit=200"),
  campaign: (id: number | string) => get<Item<Campaign>>(`/campaigns/${id}`),
  createCampaign: (c: EmailContent & { audience: Audience; category: Category }) => post<Item<Campaign>>("/campaigns", c),
  updateCampaign: (id: number, c: EmailContent & { audience: Audience; category: Category }) =>
    put<Item<Campaign>>(`/campaigns/${id}`, c),
  deleteCampaign: (id: number) => del(`/campaigns/${id}`),
  sendCampaign: (id: number, scheduledAt?: string) =>
    post<Item<Campaign>>(`/campaigns/${id}/send`, scheduledAt ? { scheduled_at: scheduledAt } : {}),
  cancelCampaign: (id: number) => post<Item<Campaign>>(`/campaigns/${id}/cancel`),
  retryCampaign: (id: number) => post<Item<Campaign>>(`/campaigns/${id}/retry`),
  duplicateCampaign: (id: number) => post<Item<Campaign>>(`/campaigns/${id}/duplicate`),

  automations: () => get<Items<EmailAutomation>>("/automations"),
  createAutomation: (a: Partial<EmailAutomation>) => post<Item<EmailAutomation>>("/automations", a),
  updateAutomation: (id: number, a: Partial<EmailAutomation>) => put<Item<EmailAutomation>>(`/automations/${id}`, a),
  deleteAutomation: (id: number) => del(`/automations/${id}`),
  automationDue: (id: number) => get<{ due: number }>(`/automations/${id}/due`),
  setAutomation: (id: number, enabled: boolean) => put<unknown>(`/automations/${id}/enabled`, { enabled }),

  messages: (q: { campaign_id?: number; status?: string; q?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") qs.set(k, String(v))
    return get<Items<EmailMessage> & { total: number }>(`/messages?${qs}`)
  },
}

/* ── content helpers ────────────────────────────────────────────────────── */

export function blankContent(accent = "#0066ff"): EmailContent {
  return {
    subject: "",
    preheader: "",
    mode: "blocks",
    html: "",
    design: {
      theme: {
        accent,
        background: "#f3f5f9",
        surface: "#ffffff",
        text: "#1f2937",
        font: "sans",
        header: "logo",
        corners: "rounded",
      },
      blocks: [
        { type: "heading", text: "", align: "left", size: "lg" },
        { type: "text", text: "", align: "left" },
      ],
    },
  }
}

export function contentOf(c: EmailContent): EmailContent {
  return { subject: c.subject, preheader: c.preheader, mode: c.mode, design: c.design, html: c.html }
}

/* ── writing to people picked on the Users page ─────────────────────────── */

const CHOSEN = "email_to_users"

/** Remembers who was picked, and returns the address of the email writer. */
export function composeTo(userIds: number[]): string {
  sessionStorage.setItem(CHOSEN, JSON.stringify(userIds))
  return "/admin/emails/compose?to=chosen"
}

/** Kept, not used up, so refreshing the page does not lose them. */
export function chosenPeople(): number[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(CHOSEN) || "[]")
    return Array.isArray(ids) ? ids.map(Number).filter((n) => n > 0) : []
  } catch {
    return []
  }
}

/* ── wording ────────────────────────────────────────────────────────────── */

/** The API stores UTC as `YYYY-MM-DD HH:MM:SS`, with no zone marker. */
export function parseTime(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(value) ? `${value.replace(" ", "T")}Z` : value)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatTime(value: string | null | undefined): string {
  const d = parseTime(value)
  return d
    ? d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "—"
}

export const people = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "person" : "people"}`

/** 90 → "90 minutes", 120 → "2 hours", 1440 → "1 day". */
export function formatAmount(amount: number, unit: "minutes" | "days"): string {
  const say = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
  if (unit === "days") return say(amount, "day")
  if (amount >= 1440 && amount % 1440 === 0) return say(amount / 1440, "day")
  if (amount >= 60 && amount % 60 === 0) return say(amount / 60, "hour")
  return say(amount, "minute")
}

export function describeTrigger(t: EmailTrigger | undefined, amount: number): string {
  if (!t) return ""
  if (amount === 0) return `Sent as soon as ${t.after.replace(/^after /, "")}`
  return `Sent ${formatAmount(amount, t.unit)} ${t.after}`
}
