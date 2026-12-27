"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userEmail: string;
  storageUsedFormatted?: string;
}

interface DeleteResponse {
  success?: boolean;
  redirect_url?: string;
  error?: string;
  message?: string;
}

export function DeleteAccountDialog({
  open,
  onOpenChange,
  userEmail,
  storageUsedFormatted,
}: DeleteAccountDialogProps) {
  const router = useRouter();
  const [typedEmail, setTypedEmail] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setTypedEmail("");
    setAcknowledged(false);
    setReason("");
    setSubmitting(false);
  }

  function handleOpenChange(next: boolean) {
    if (!submitting) {
      onOpenChange(next);
      if (!next) reset();
    }
  }

  const emailMatches =
    typedEmail.trim().toLowerCase() === userEmail.trim().toLowerCase() &&
    typedEmail.length > 0;
  const canSubmit = emailMatches && acknowledged && !submitting;

  async function handleDelete() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation_email: typedEmail.trim(),
          reason: reason.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as DeleteResponse;

      if (!res.ok || !data.success) {
        const msg =
          data.message ||
          data.error ||
          "Failed to delete account. Please try again or contact support.";
        toast.error(msg);
        setSubmitting(false);
        return;
      }

      // Sign out so the now-invalid session doesn't flash protected pages
      // before the redirect lands.
      try {
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {
        // best-effort
      }

      toast.success("Your account has been deleted.");
      const target = data.redirect_url || "/login?deleted=1";
      router.push(target);
    } catch (err) {
      console.error("Account deletion failed:", err);
      toast.error("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <DialogTitle className="text-red-700">
                Delete your account
              </DialogTitle>
              <DialogDescription>
                This is permanent and cannot be undone.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* What gets deleted */}
          <div className="rounded-lg border border-red-200 bg-red-50/60 px-4 py-3">
            <p className="font-medium text-red-800 mb-2">
              The following will be permanently destroyed:
            </p>
            <ul className="space-y-1 text-red-700">
              <li>• All contacts, deals, leads, quotations, orders, invoices</li>
              <li>
                • All uploaded documents and files
                {storageUsedFormatted ? ` (${storageUsedFormatted} used)` : ""}
              </li>
              <li>• Accounting records, expense claims, payroll history</li>
              <li>• HRM data, employees, leave records, attendance logs</li>
              <li>• AI settings, API keys, custom prompts, conversations</li>
              <li>• Your login — you cannot recover this account</li>
            </ul>
          </div>

          {/* Type-to-confirm */}
          <div className="space-y-2">
            <Label htmlFor="confirm-email" className="text-xs">
              Type your email to confirm: <span className="font-mono">{userEmail}</span>
            </Label>
            <Input
              id="confirm-email"
              type="email"
              autoComplete="off"
              value={typedEmail}
              onChange={(e) => setTypedEmail(e.target.value)}
              placeholder={userEmail}
              disabled={submitting}
              className={
                typedEmail.length > 0 && !emailMatches
                  ? "border-red-400 focus-visible:ring-red-500"
                  : ""
              }
            />
            {typedEmail.length > 0 && !emailMatches && (
              <p className="text-xs text-red-600">Email does not match.</p>
            )}
          </div>

          {/* Optional reason */}
          <div className="space-y-2">
            <Label htmlFor="delete-reason" className="text-xs text-slate-500">
              Reason (optional, helps us improve)
            </Label>
            <Textarea
              id="delete-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tell us why you're leaving..."
              rows={2}
              maxLength={500}
              disabled={submitting}
            />
          </div>

          {/* Final ACK */}
          <label className="flex items-start gap-2 cursor-pointer rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              disabled={submitting}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span className="text-xs text-slate-700">
              I understand this is permanent and irreversible. All data linked
              to this account will be destroyed and cannot be recovered.
            </span>
          </label>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={!canSubmit}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4 mr-2" />
                Permanently Delete
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
