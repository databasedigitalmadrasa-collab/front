"use client"

import { useId, useRef } from "react"
import { Bold, Braces, Italic, Link2, List } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { monoFont } from "@/components/admin/emails/ui"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { EmailVariable } from "@/lib/emails"

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  variables: EmailVariable[]
  multiline?: boolean
  /** Bold, italic, link and list buttons, for the text block. */
  formatting?: boolean
  placeholder?: string
  hint?: string
  rows?: number
  mono?: boolean
}

/** A text field that can drop a personal detail, like the first name, in at the cursor. */
export function VariableField({ label, value, onChange, variables, multiline, formatting, placeholder, hint, rows = 4, mono }: Props) {
  const id = useId()
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  /** Replace the selection, then put the cursor where typing should continue. */
  const edit = (make: (selected: string) => { text: string; from: number; to: number }) => {
    const el = ref.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = make(value.slice(start, end))
    onChange(value.slice(0, start) + next.text + value.slice(end))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + next.from, start + next.to)
    })
  }

  const insertVariable = (name: string) =>
    edit(() => {
      // Names can be missing, so the first name comes with something to fall back on.
      const text = name === "first_name" ? "{{first_name|friend}}" : `{{${name}}}`
      return { text, from: text.length, to: text.length }
    })
  const wrap = (mark: string, sample: string) =>
    edit((s) => {
      const inner = s || sample
      return { text: `${mark}${inner}${mark}`, from: mark.length, to: mark.length + inner.length }
    })
  const link = () =>
    edit((s) => {
      const text = `[${s || "link text"}](https://)`
      return { text, from: text.length - 1, to: text.length - 1 }
    })
  const list = () =>
    edit((s) => {
      const text = (s || "First point").split("\n").map((l) => `- ${l}`).join("\n")
      return { text, from: text.length, to: text.length }
    })

  const tool = "inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
  const common = { id, ref, value, placeholder, "aria-describedby": hint ? `${id}-hint` : undefined }

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label}
        </Label>
        <div className="flex items-center gap-0.5">
          {formatting && (
            <>
              <button type="button" className={tool} onClick={() => wrap("**", "bold text")} aria-label="Bold" title="Bold">
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={tool} onClick={() => wrap("*", "italic text")} aria-label="Italic" title="Italic">
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={tool} onClick={link} aria-label="Link" title="Link">
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={tool} onClick={list} aria-label="Bulleted list" title="Bulleted list">
                <List className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#0066ff] hover:bg-blue-50"
              >
                <Braces className="h-3.5 w-3.5" /> Personalise
              </button>
            </DropdownMenuTrigger>
            {/* Focus goes back to the text field, not to this button. */}
            <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
              <DropdownMenuLabel>Filled in for each person</DropdownMenuLabel>
              {variables.map((v) => (
                <DropdownMenuItem key={v.name} onSelect={() => insertVariable(v.name)} className="flex justify-between gap-3">
                  <span>{v.label}</span>
                  <span className="max-w-28 truncate text-xs text-slate-400">{v.sample === "#" ? "" : v.sample}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {multiline ? (
        <Textarea
          {...common}
          dir="auto"
          rows={rows}
          spellCheck={!mono}
          className={mono ? "field-sizing-fixed whitespace-pre text-xs leading-5 md:text-xs" : undefined}
          style={mono ? monoFont : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input {...common} dir="auto" onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  )
}
