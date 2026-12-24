"use client"

import type React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Mail, Plus } from "lucide-react"
import { primaryClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/toaster"
import { cn } from "@/lib/utils"

const TABS = [
  { href: "/admin/emails", label: "Emails" },
  { href: "/admin/emails/templates", label: "Templates" },
  { href: "/admin/emails/automations", label: "Automations" },
  { href: "/admin/emails/activity", label: "Activity" },
  { href: "/admin/emails/settings", label: "Settings" },
]

export default function EmailsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Frame>{children}</Frame>
      {/* Nothing above this mounts one, and without it "saved" and "failed" are never shown. */}
      <Toaster />
    </>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // Writing an email or a template is a screen of its own, with its own header.
  if (!TABS.some((t) => t.href === pathname)) return <>{children}</>

  return (
    // The zero-minimum column keeps the tab row and wide tables scrolling inside
    // the page: the admin shell would otherwise stretch to fit them on a phone.
    <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50">
            <Mail className="h-5 w-5 text-[#0066ff]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Emails</h1>
            <p className="text-sm text-slate-500">Write to students, and set up the emails that send themselves.</p>
          </div>
        </div>
        <Button asChild className={primaryClass}>
          <Link href="/admin/emails/compose">
            <Plus className="h-4 w-4" /> New email
          </Link>
        </Button>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Email sections">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={pathname === t.href ? "page" : undefined}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold",
              pathname === t.href ? "border-[#0066ff] text-[#0066ff]" : "border-transparent text-slate-600 hover:text-slate-900",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  )
}
