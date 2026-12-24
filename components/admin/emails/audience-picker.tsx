"use client"

import { useEffect, useId, useState } from "react"
import { Loader2, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type Audience, type Category, type EmailMeta, type Person, emailsApi, people } from "@/lib/emails"
import { cn } from "@/lib/utils"

const TYPES: { value: Audience["type"]; label: string }[] = [
  { value: "users", label: "People I choose" },
  { value: "students", label: "All students" },
  { value: "subscribed", label: "Students with a paid plan" },
  { value: "plan", label: "Students on one plan" },
  { value: "inactive", label: "Students who have stopped learning" },
  { value: "not_subscribed", label: "Accounts without a paid plan" },
  { value: "affiliates", label: "Affiliates" },
  { value: "everyone", label: "Everyone with an account" },
]

export interface AudienceSize {
  total: number
  skipped: number
  recipients: number
}

interface Props {
  value: Audience
  onChange: (a: Audience) => void
  category: Category
  onCategoryChange: (c: Category) => void
  meta: EmailMeta
  size: AudienceSize | null
  onSize: (size: AudienceSize | null) => void
}

export function AudiencePicker({ value, onChange, category, onCategoryChange, meta, size, onSize }: Props) {
  const id = useId()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    onSize(null)
    setError(null)
    const timer = setTimeout(() => {
      emailsApi.audience(value, category).then(
        (s) => live && onSize(s),
        (e: Error) => live && setError(e.message),
      )
    }, 200)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // onSize is a state setter, so it never changes.
  }, [value, category, onSize])

  const pickType = (type: Audience["type"]) => {
    if (type === "plan") onChange({ type, plan_id: meta.plans[0]?.id ?? 0 })
    else if (type === "inactive") onChange({ type, days: 14 })
    else if (type === "users") onChange({ type, user_ids: [] })
    else onChange({ type })
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-type`} className="text-xs font-semibold text-slate-700">
            Send to
          </Label>
          <Select value={value.type} onValueChange={(v) => pickType(v as Audience["type"])}>
            <SelectTrigger id={`${id}-type`} className="w-full sm:w-80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {value.type === "plan" && (
          <Select value={String(value.plan_id)} onValueChange={(v) => onChange({ type: "plan", plan_id: Number(v) })}>
            <SelectTrigger aria-label="Plan" className="w-full sm:w-80">
              <SelectValue placeholder="Choose a plan" />
            </SelectTrigger>
            <SelectContent>
              {meta.plans.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.title} ({people(p.members)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {value.type === "inactive" && (
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <label htmlFor={`${id}-days`}>No lesson in the last</label>
            <Input
              id={`${id}-days`}
              type="number"
              min={1}
              max={365}
              value={value.days || ""}
              onChange={(e) => onChange({ type: "inactive", days: Number(e.target.value) })}
              className="w-20"
            />
            days
          </div>
        )}

        {value.type === "users" && <PeoplePicker ids={value.user_ids} onChange={(user_ids) => onChange({ type: "users", user_ids })} />}

        <p className="min-h-5 text-sm" aria-live="polite">
          {error ? (
            <span className="text-rose-700">{error}</span>
          ) : !size ? (
            <span className="text-slate-500">Counting…</span>
          ) : size.recipients === 0 ? (
            <span className="text-amber-800">
              {value.type === "users" && !value.user_ids.length ? "Search for someone to add them." : "Nobody would get this."}
              {size.skipped > 0 && ` ${people(size.skipped)} unsubscribed.`}
            </span>
          ) : (
            <span className="text-slate-700">
              <strong className="text-slate-900">{people(size.recipients)}</strong> will get this.
              {size.skipped > 0 && ` ${people(size.skipped)} unsubscribed and will be left out.`}
            </span>
          )}
        </p>
      </div>

      <CategoryPicker value={category} onChange={onCategoryChange} />
    </div>
  )
}

export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  const options: { value: Category; title: string; text: string }[] = [
    { value: "announcement", title: "Announcement", text: "News for a group. Has an unsubscribe link, and skips anyone who used it." },
    { value: "service", title: "About their account or class", text: "Something they need to know. Reaches people who unsubscribed too." },
  ]
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-xs font-semibold text-slate-700">Kind of email</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer gap-2.5 rounded-xl border p-3 has-focus-visible:ring-2 has-focus-visible:ring-[#0066ff]/40",
              value === o.value ? "border-[#0066ff] bg-[#0066ff]/5" : "border-slate-200 hover:border-slate-300",
            )}
          >
            <input
              type="radio"
              name="email-category"
              className="mt-0.5 accent-[#0066ff]"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>
              <span className="block text-sm font-semibold text-slate-900">{o.title}</span>
              <span className="block text-xs leading-5 text-slate-600">{o.text}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="text-xs leading-5 text-slate-500">
        Cloudflare’s email service does not allow promotional email. Keep these about classes, courses and accounts, or sending can be paused.
      </p>
    </fieldset>
  )
}

function PeoplePicker({ ids, onChange }: { ids: number[]; onChange: (ids: number[]) => void }) {
  const [known, setKnown] = useState<Map<number, Person>>(new Map())
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<Person[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const remember = (list: Person[]) =>
    setKnown((m) => {
      const next = new Map(m)
      for (const p of list) next.set(p.id, p)
      return next
    })

  // Arriving with people already chosen (from the Users page, or a saved draft).
  // In batches, as the ids travel in the address; each answer sets off the next.
  const missing = ids
    .filter((i) => !known.has(i))
    .slice(0, 200)
    .join(",")
  useEffect(() => {
    if (!missing) return
    let live = true
    emailsApi.peopleByIds(missing.split(",").map(Number)).then(
      (r) => live && remember(r.items),
      () => {},
    )
    return () => {
      live = false
    }
  }, [missing])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults(null)
      setSearching(false)
      return
    }
    let live = true
    setSearching(true)
    const timer = setTimeout(() => {
      emailsApi
        .people(q)
        .then(
          (r) => {
            if (!live) return
            setResults(r.items)
            setFailed(false)
          },
          () => {
            if (!live) return
            setResults([])
            setFailed(true)
          },
        )
        .finally(() => live && setSearching(false))
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [query])

  const add = (p: Person) => {
    remember([p])
    onChange([...ids, p.id])
  }
  // Enter adds a person only when there is no doubt who is meant.
  const only = !searching && results?.length === 1 && !ids.includes(results[0].id) ? results[0] : null

  const shown = showAll ? ids : ids.slice(0, 12)

  return (
    <div className="space-y-2.5">
      <div className="relative sm:w-80">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            e.preventDefault()
            if (!only) return
            add(only)
            setQuery("")
          }}
          placeholder="Search by name or email"
          aria-label="Search for a person"
          className="pl-9"
        />
        {searching && <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-slate-400" />}
      </div>
      {results && (
        <ul className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 sm:w-96">
          {results.length === 0 && <li className="px-3 py-2.5 text-sm text-slate-500">{failed ? "The search did not work. Try again." : "No one found."}</li>}
          {results.map((p) => {
            const chosen = ids.includes(p.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={chosen}
                  onClick={() => add(p)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{p.full_name}</span>
                    <span className="block truncate text-xs text-slate-500">{p.email}</span>
                  </span>
                  <span className="text-xs font-semibold text-[#0066ff]">{chosen ? "Added" : "Add"}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {ids.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {shown.map((i) => {
            const p = known.get(i)
            return (
              <span key={i} className="inline-flex max-w-64 items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs text-slate-800">
                <span className="truncate" title={p?.email}>
                  {p?.full_name ?? "…"}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(ids.filter((x) => x !== i))}
                  aria-label={`Remove ${p?.full_name ?? "person"}`}
                  className="rounded-full p-1 hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )
          })}
          {ids.length > shown.length && (
            <button type="button" onClick={() => setShowAll(true)} className="px-2 text-xs font-semibold text-[#0066ff]">
              and {ids.length - shown.length} more
            </button>
          )}
        </div>
      )}
    </div>
  )
}
