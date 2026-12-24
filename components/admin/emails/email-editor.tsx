"use client"

import { useRef, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Code2,
  Copy,
  Heading,
  ImageIcon,
  LayoutList,
  Minus,
  MousePointerClick,
  MoveVertical,
  Plus,
  Trash2,
  Type,
} from "lucide-react"
import { Confirm, cardClass, monoFont } from "@/components/admin/emails/ui"
import { VariableField } from "@/components/admin/emails/variable-field"
import { MediaSelectorModal } from "@/components/admin/media-selector-modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import {
  type Align,
  type BlockType,
  type Category,
  type EmailBlock,
  type EmailContent,
  type EmailTheme,
  type EmailVariable,
  emailsApi,
} from "@/lib/emails"
import { cn } from "@/lib/utils"

const BLOCKS: { type: BlockType; label: string; icon: typeof Type; make: () => EmailBlock }[] = [
  { type: "heading", label: "Heading", icon: Heading, make: () => ({ type: "heading", text: "", align: "left", size: "lg" }) },
  { type: "text", label: "Text", icon: Type, make: () => ({ type: "text", text: "", align: "left" }) },
  { type: "button", label: "Button", icon: MousePointerClick, make: () => ({ type: "button", label: "", url: "{{dashboard_url}}", align: "left" }) },
  { type: "image", label: "Image", icon: ImageIcon, make: () => ({ type: "image", url: "", alt: "", link: "", width: 100 }) },
  { type: "details", label: "Details", icon: LayoutList, make: () => ({ type: "details", rows: [{ label: "", value: "" }] }) },
  { type: "divider", label: "Line", icon: Minus, make: () => ({ type: "divider" }) },
  { type: "spacer", label: "Space", icon: MoveVertical, make: () => ({ type: "spacer", height: 24 }) },
]
const INFO = Object.fromEntries(BLOCKS.map((b) => [b.type, b])) as Record<BlockType, (typeof BLOCKS)[number]>

function summary(b: EmailBlock): string {
  switch (b.type) {
    case "heading":
    case "text":
      return b.text.replace(/\s+/g, " ").trim()
    case "button":
      return b.label
    case "image":
      return b.alt || b.url.split("/").pop() || ""
    case "details":
      return b.rows.map((r) => r.label).filter(Boolean).join(", ")
    default:
      return ""
  }
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold text-slate-700">{label}</legend>
      <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium",
              value === o.value ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

const ALIGN: { value: Align; label: string }[] = [
  { value: "left", label: "Start" },
  { value: "center", label: "Centre" },
  { value: "right", label: "End" },
]

export function ColourField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  // Typing passes through half-finished values; only a whole colour is passed on.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-slate-700">{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}, colour picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-11 cursor-pointer rounded-md border border-input bg-white p-1"
        />
        <Input
          aria-label={`${label}, hex code`}
          value={draft ?? value}
          maxLength={7}
          className="w-28 text-sm"
          style={monoFont}
          onChange={(e) => {
            setDraft(e.target.value)
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase())
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
    </div>
  )
}

interface Props {
  value: EmailContent
  onChange: (next: EmailContent) => void
  variables: EmailVariable[]
  category: Category
}

/** Subject, content and look of one email. Used for templates and for one-off emails alike. */
export function EmailEditor({ value, onChange, variables, category }: Props) {
  const { toast } = useToast()
  const [tab, setTab] = useState<"content" | "style">("content")
  const [open, setOpen] = useState<number | null>(null)
  const [pickImage, setPickImage] = useState<number | null>(null)
  const [toBlocks, setToBlocks] = useState(false)

  const { blocks, theme } = value.design
  // Blocks have no id of their own, so each gets a key that follows it around:
  // with index keys, moving a block would leave the cursor in its neighbour.
  const keys = useRef<number[]>([])
  const nextKey = useRef(0)
  while (keys.current.length < blocks.length) keys.current.push(nextKey.current++)
  keys.current.length = blocks.length

  const setBlocks = (next: EmailBlock[]) => onChange({ ...value, design: { ...value.design, blocks: next } })
  const setTheme = (patch: Partial<EmailTheme>) => onChange({ ...value, design: { ...value.design, theme: { ...theme, ...patch } } })
  const setBlock = (i: number, patch: Partial<EmailBlock>) =>
    setBlocks(blocks.map((b, j) => (j === i ? ({ ...b, ...patch } as EmailBlock) : b)))

  const insertAt = (i: number, block: EmailBlock) => {
    keys.current.splice(i, 0, nextKey.current++)
    setBlocks([...blocks.slice(0, i), block, ...blocks.slice(i)])
    setOpen(i)
  }
  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= blocks.length) return
    const next = [...blocks]
    ;[next[i], next[j]] = [next[j], next[i]]
    ;[keys.current[i], keys.current[j]] = [keys.current[j], keys.current[i]]
    setBlocks(next)
    setOpen(open === i ? j : open === j ? i : open)
  }
  const remove = (i: number) => {
    keys.current.splice(i, 1)
    setBlocks(blocks.filter((_, j) => j !== i))
    setOpen(open === null || open === i ? null : open > i ? open - 1 : open)
  }

  const editAsHtml = async () => {
    try {
      // Start from the design as it stands, with the personal details still as placeholders.
      const html = value.html.trim() ? value.html : (await emailsApi.preview(value, category, true)).html
      onChange({ ...value, mode: "html", html })
    } catch (e) {
      toast({ title: "Could not open the HTML", description: (e as Error).message, variant: "destructive" })
    }
  }

  const fields = (b: EmailBlock, i: number) => {
    switch (b.type) {
      case "heading":
        return (
          <>
            <VariableField label="Heading" value={b.text} variables={variables} onChange={(text) => setBlock(i, { text })} />
            <div className="flex flex-wrap gap-4">
              <Segmented label="Position" value={b.align ?? "left"} options={ALIGN} onChange={(align) => setBlock(i, { align })} />
              <Segmented
                label="Size"
                value={b.size ?? "lg"}
                options={[
                  { value: "lg", label: "Large" },
                  { value: "md", label: "Small" },
                ]}
                onChange={(size) => setBlock(i, { size })}
              />
            </div>
          </>
        )
      case "text":
        return (
          <>
            <VariableField
              label="Text"
              multiline
              formatting
              value={b.text}
              variables={variables}
              onChange={(text) => setBlock(i, { text })}
              hint="Leave a blank line to start a new paragraph."
            />
            <div className="flex flex-wrap gap-4">
              <Segmented label="Position" value={b.align ?? "left"} options={ALIGN} onChange={(align) => setBlock(i, { align })} />
              <Segmented
                label="Size"
                value={b.muted ? "small" : "normal"}
                options={[
                  { value: "normal", label: "Normal" },
                  { value: "small", label: "Small, grey" },
                ]}
                onChange={(v) => setBlock(i, { muted: v === "small" })}
              />
            </div>
          </>
        )
      case "button":
        return (
          <>
            <VariableField label="Button text" value={b.label} variables={variables} onChange={(label) => setBlock(i, { label })} />
            <VariableField
              label="Opens this link"
              value={b.url}
              variables={variables}
              placeholder="https://"
              onChange={(url) => setBlock(i, { url })}
            />
            <Segmented label="Position" value={b.align ?? "left"} options={ALIGN} onChange={(align) => setBlock(i, { align })} />
          </>
        )
      case "image":
        return (
          <>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor={`image-${i}`} className="text-xs font-semibold text-slate-700">
                  Image address
                </Label>
                <Input id={`image-${i}`} value={b.url} placeholder="https://" onChange={(e) => setBlock(i, { url: e.target.value })} />
              </div>
              <Button type="button" variant="outline" onClick={() => setPickImage(i)}>
                Choose image
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`alt-${i}`} className="text-xs font-semibold text-slate-700">
                Description
              </Label>
              <Input id={`alt-${i}`} value={b.alt ?? ""} onChange={(e) => setBlock(i, { alt: e.target.value })} />
              <p className="text-xs text-slate-500">Shown when the image is blocked, and read aloud by screen readers.</p>
            </div>
            <VariableField
              label="Opens this link (optional)"
              value={b.link ?? ""}
              variables={variables}
              placeholder="https://"
              onChange={(link) => setBlock(i, { link })}
            />
            <div className="space-y-1.5">
              <Label htmlFor={`width-${i}`} className="text-xs font-semibold text-slate-700">
                Width: {b.width ?? 100}%
              </Label>
              <input
                id={`width-${i}`}
                type="range"
                min={10}
                max={100}
                step={5}
                value={b.width ?? 100}
                onChange={(e) => setBlock(i, { width: Number(e.target.value) })}
                className="w-full accent-[#0066ff]"
              />
            </div>
          </>
        )
      case "details":
        return (
          <div className="space-y-3">
            {b.rows.map((r, k) => {
              const setRow = (patch: Partial<typeof r>) => setBlock(i, { rows: b.rows.map((x, n) => (n === k ? { ...x, ...patch } : x)) })
              return (
                <div key={k} className="grid grid-cols-[1fr_1.6fr_auto] items-end gap-2">
                  <PlainField id={`row-${i}-${k}`} label="Label" value={r.label} onChange={(label) => setRow({ label })} />
                  <VariableField label="Value" value={r.value} variables={variables} onChange={(v) => setRow({ value: v })} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove row ${k + 1}`}
                    onClick={() => setBlock(i, { rows: b.rows.filter((_, n) => n !== k) })}
                  >
                    <Trash2 className="h-4 w-4 text-slate-500" />
                  </Button>
                </div>
              )
            })}
            <Button type="button" variant="outline" size="sm" onClick={() => setBlock(i, { rows: [...b.rows, { label: "", value: "" }] })}>
              <Plus className="h-4 w-4" /> Add row
            </Button>
          </div>
        )
      case "spacer":
        return (
          <div className="space-y-1.5">
            <Label htmlFor={`height-${i}`} className="text-xs font-semibold text-slate-700">
              Height: {b.height ?? 24} pixels
            </Label>
            <input
              id={`height-${i}`}
              type="range"
              min={8}
              max={96}
              step={4}
              value={b.height ?? 24}
              onChange={(e) => setBlock(i, { height: Number(e.target.value) })}
              className="w-full accent-[#0066ff]"
            />
          </div>
        )
      case "divider":
        return <p className="text-sm text-slate-500">A thin line across the email. There is nothing to set.</p>
    }
  }

  const icon = "inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"

  return (
    <div className="space-y-4">
      <section className={cn(cardClass, "space-y-4 p-5")}>
        <VariableField label="Subject" value={value.subject} variables={variables} onChange={(subject) => onChange({ ...value, subject })} />
        <VariableField
          label="Inbox preview line (optional)"
          value={value.preheader}
          variables={variables}
          onChange={(preheader) => onChange({ ...value, preheader })}
          hint="Shown in grey after the subject in most inboxes."
        />
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3">
          {value.mode === "blocks" ? (
            <>
              <div className="flex gap-1" role="tablist" aria-label="Edit">
                {(["content", "style"] as const).map((t) => (
                  <button
                    key={t}
                    role="tab"
                    type="button"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-semibold",
                      tab === t ? "bg-[#0066ff]/10 text-[#0066ff]" : "text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {t === "content" ? "Content" : "Style"}
                  </button>
                ))}
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={editAsHtml}>
                <Code2 className="h-4 w-4" /> Edit as HTML
              </Button>
            </>
          ) : (
            <>
              <h2 className="text-sm font-semibold text-slate-900">Custom HTML</h2>
              <Button type="button" variant="ghost" size="sm" onClick={() => setToBlocks(true)}>
                Back to blocks
              </Button>
            </>
          )}
        </div>

        {value.mode === "html" ? (
          <div className="p-5">
            <VariableField
              label="HTML"
              multiline
              mono
              rows={26}
              value={value.html}
              variables={variables}
              onChange={(html) => onChange({ ...value, html })}
              hint="Use inline styles and tables: many mail apps ignore style sheets. Scripts never run in email."
            />
          </div>
        ) : tab === "style" ? (
          <div className="space-y-5 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <ColourField label="Buttons and links" value={theme.accent} onChange={(accent) => setTheme({ accent })} />
              <ColourField label="Text" value={theme.text} onChange={(text) => setTheme({ text })} />
              <ColourField label="Page background" value={theme.background} onChange={(background) => setTheme({ background })} />
              <ColourField label="Email background" value={theme.surface} onChange={(surface) => setTheme({ surface })} />
            </div>
            <Segmented
              label="Top of the email"
              value={theme.header}
              options={[
                { value: "logo", label: "Logo and name" },
                { value: "banner", label: "Coloured banner" },
                { value: "none", label: "Nothing" },
              ]}
              onChange={(header) => setTheme({ header })}
            />
            <Segmented
              label="Font"
              value={theme.font}
              options={[
                { value: "sans", label: "Clean" },
                { value: "serif", label: "Classic" },
                { value: "rounded", label: "Friendly" },
              ]}
              onChange={(font) => setTheme({ font })}
            />
            <Segmented
              label="Corners"
              value={theme.corners}
              options={[
                { value: "rounded", label: "Rounded" },
                { value: "square", label: "Square" },
              ]}
              onChange={(corners) => setTheme({ corners })}
            />
          </div>
        ) : (
          <div className="p-3">
            <ul className="space-y-2">
              {blocks.map((b, i) => {
                const { icon: Icon, label } = INFO[b.type]
                const isOpen = open === i
                return (
                  <li key={keys.current[i]} className={cn("rounded-xl border", isOpen ? "border-[#0066ff]/40" : "border-slate-200")}>
                    <div className="flex items-center gap-1 pr-1.5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : i)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="shrink-0 text-sm font-semibold text-slate-800">{label}</span>
                        <span className="truncate text-sm text-slate-500" dir="auto">
                          {summary(b)}
                        </span>
                        <ChevronDown className={cn("ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform", isOpen && "rotate-180")} />
                      </button>
                      <button type="button" className={icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${label} up`}>
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className={icon}
                        disabled={i === blocks.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={`Move ${label} down`}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className={cn(icon, "hidden sm:inline-flex")}
                        onClick={() => insertAt(i + 1, structuredClone(b))}
                        aria-label={`Duplicate ${label}`}
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button type="button" className={icon} onClick={() => remove(i)} aria-label={`Delete ${label}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {isOpen && <div className="space-y-4 border-t border-slate-100 p-4">{fields(b, i)}</div>}
                  </li>
                )
              })}
            </ul>
            <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3">
              <p className="mb-2 text-xs font-semibold text-slate-600">Add a block</p>
              <div className="flex flex-wrap gap-1.5">
                {BLOCKS.map((b) => (
                  <Button key={b.type} type="button" variant="outline" size="sm" onClick={() => insertAt(blocks.length, b.make())}>
                    <b.icon className="h-4 w-4" /> {b.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      <MediaSelectorModal
        isOpen={pickImage !== null}
        onClose={() => setPickImage(null)}
        bucket="static"
        filterType="image"
        onSelect={(url) => {
          if (pickImage !== null) setBlock(pickImage, { url })
          setPickImage(null)
        }}
      />
      <Confirm
        open={toBlocks}
        onOpenChange={setToBlocks}
        title="Go back to blocks?"
        description="The blocks are as you left them. Changes you made in the HTML are not carried over and will be lost."
        action="Go back to blocks"
        onConfirm={async () => onChange({ ...value, mode: "blocks", html: "" })}
      />
    </div>
  )
}

/** A plain labelled input, lined up with the taller VariableField next to it. */
function PlainField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-7 items-center">
        <Label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label}
        </Label>
      </div>
      <Input id={id} dir="auto" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
