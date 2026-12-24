"use client"

import { useCallback, useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import { LoadError, Loading, StatusPill, cardClass } from "@/components/admin/emails/ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type EmailMessage, emailsApi, formatTime } from "@/lib/emails"

const PAGE = 50

/** Who was sent what. For one email when `campaignId` is given, else everything. */
export function MessageTable({ campaignId, refresh }: { campaignId?: number; refresh?: unknown }) {
  const [items, setItems] = useState<EmailMessage[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState("all")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim())
      setPage(0)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const load = useCallback(async () => {
    try {
      const r = await emailsApi.messages({
        campaign_id: campaignId,
        status: status === "all" ? undefined : status,
        q: search,
        limit: PAGE,
        offset: page * PAGE,
      })
      setItems(r.items)
      setTotal(r.total)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [campaignId, status, search, page])

  useEffect(() => {
    load()
  }, [load, refresh])

  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <section className={`${cardClass} overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/80 p-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or email"
            aria-label="Search by name or email"
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        >
          <SelectTrigger aria-label="Status" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any status</SelectItem>
            <SelectItem value="sent">Sent</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="waiting">Waiting</SelectItem>
            <SelectItem value="skipped">Not sent</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {error ? (
        <LoadError message={error} onRetry={load} />
      ) : !items ? (
        <Loading />
      ) : items.length === 0 ? (
        <p className="py-14 text-center text-sm text-slate-500">
          {search || status !== "all" ? "Nothing matches." : "No emails have been sent yet."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead className="pl-4">Person</TableHead>
              {!campaignId && <TableHead>Email</TableHead>}
              <TableHead>Status</TableHead>
              <TableHead className="pr-4 text-right">Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="pl-4">
                  <div className="max-w-56 truncate font-medium text-slate-900">{m.to_name || m.to_email}</div>
                  <div className="max-w-56 truncate text-xs text-slate-500">{m.to_email}</div>
                </TableCell>
                {!campaignId && (
                  <TableCell>
                    <div className="max-w-72 truncate text-slate-800" dir="auto">
                      {m.subject || "—"}
                    </div>
                    <div className="max-w-72 truncate text-xs text-slate-500">
                      {m.automation_name ? `Automation: ${m.automation_name}` : m.campaign_id ? "Sent by an admin" : "A deleted automation"}
                    </div>
                  </TableCell>
                )}
                <TableCell className="whitespace-normal">
                  <StatusPill status={m.status} />
                  {m.error && m.status !== "sent" && <div className="mt-1 max-w-64 text-xs text-slate-600">{m.error}</div>}
                </TableCell>
                <TableCell className="whitespace-nowrap pr-4 text-right text-sm text-slate-600">{formatTime(m.sent_at ?? m.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {total > PAGE && (
        <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-3 text-sm text-slate-600">
          <span>
            Page {page + 1} of {pages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="h-4 w-4" /> Newer
            </Button>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
              Older <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
