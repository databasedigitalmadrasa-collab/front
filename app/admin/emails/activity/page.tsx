import { MessageTable } from "@/components/admin/emails/message-table"

export default function EmailActivityPage() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Every email sent from here, newest first. “Sent” means Cloudflare accepted it. Bounces and spam reports are in the Cloudflare dashboard.
      </p>
      <MessageTable />
    </div>
  )
}
