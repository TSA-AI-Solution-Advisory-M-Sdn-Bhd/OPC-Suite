"use client";

import * as React from "react";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Tailwind max-width for the desktop variant. Defaults to `max-w-lg`. */
  desktopWidth?: string;
  /** Tailwind max-height for the mobile drawer. Defaults to `max-h-[90dvh]`. */
  mobileHeight?: string;
  children: React.ReactNode;
  /** Footer rendered fixed at bottom (above the safe-area) on mobile. */
  footer?: React.ReactNode;
  /** Disable closing on outside click / Escape. */
  preventClose?: boolean;
}

/**
 * Mobile-friendly modal:
 *   - ≥ 768px  → centred shadcn Dialog
 *   - < 768px  → vaul bottom Drawer with a drag-handle
 *
 * Same API as a normal Dialog, plus optional `footer` slot that stays visible
 * above the safe-area inset on iOS.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  desktopWidth = "max-w-lg",
  mobileHeight = "max-h-[90dvh]",
  children,
  footer,
  preventClose = false,
}: ResponsiveDialogProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  if (isDesktop) {
    return (
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (preventClose && !v) return;
          onOpenChange(v);
        }}
      >
        <DialogContent
          className={cn(
            "w-full",
            desktopWidth,
            "max-h-[90dvh] overflow-y-auto"
          )}
          onPointerDownOutside={(e) => preventClose && e.preventDefault()}
          onEscapeKeyDown={(e) => preventClose && e.preventDefault()}
        >
          {(title || description) && (
            <DialogHeader>
              {title && <DialogTitle>{title}</DialogTitle>}
              {description && <DialogDescription>{description}</DialogDescription>}
            </DialogHeader>
          )}
          <div className="min-w-0">{children}</div>
          {footer && (
            <div className="border-t pt-4 flex flex-col-reverse sm:flex-row sm:justify-end sm:gap-2 gap-2">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(v) => {
        if (preventClose && !v) return;
        onOpenChange(v);
      }}
      shouldScaleBackground
      dismissible={!preventClose}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Drawer.Content
          className={cn(
            "fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-2xl bg-white outline-none",
            mobileHeight,
            "pb-[env(safe-area-inset-bottom)]"
          )}
        >
          {/* Drag handle */}
          <div className="mx-auto mt-2 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-gray-300" />

          {/* Required for accessibility — title is announced even when visually hidden */}
          <Drawer.Title
            className={cn(
              "px-4 pt-2 text-base font-semibold text-gray-900",
              !title && "sr-only"
            )}
          >
            {title ?? "Dialog"}
          </Drawer.Title>
          {description && (
            <Drawer.Description className="px-4 pb-2 text-sm text-gray-500">
              {description}
            </Drawer.Description>
          )}

          {!preventClose && (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="absolute right-3 top-3 rounded-full p-1.5 text-gray-400 hover:bg-gray-100"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto px-4 pb-4 pt-3 min-w-0">
            {children}
          </div>

          {footer && (
            <div className="border-t bg-white px-4 py-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
