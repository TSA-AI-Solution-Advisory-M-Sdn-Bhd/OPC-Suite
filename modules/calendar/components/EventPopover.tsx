"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2, X } from "lucide-react";

/**
 * Google-Calendar-style anchored popover. Positioned next to the clicked
 * event element rather than as a centred full-screen modal.
 */

export interface EventPopoverData {
  /** DOMRect of the element that triggered the popover (used for positioning). */
  anchorRect: DOMRect;
  title: string;
  /** Source label shown above the title ("Meetings", "Sales Orders", "My Calendar"…). */
  sourceLabel: string;
  /** Color swatch shown next to source label. */
  sourceColor: string;
  start: Date | null;
  end: Date | null;
  allDay?: boolean;
  description?: string | null;
  location?: string | null;
  /** External link (system events) — renders "View details →". */
  href?: string;
  /** True if this is a user-owned event that can be edited / deleted. */
  isEditable?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

interface Props {
  data: EventPopoverData;
  onClose: () => void;
}

const POPOVER_WIDTH = 320;
const POPOVER_MARGIN = 12;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function EventPopover({ data, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Compute popover position relative to the viewport, then place it next to
  // the anchor with a small margin. Clamp inside the viewport so it can never
  // overflow on mobile.
  useEffect(() => {
    function reposition() {
      const rect = data.anchorRect;
      const node = ref.current;
      const measured = node?.getBoundingClientRect();
      const popHeight = measured?.height ?? 180;

      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Prefer placing the popover to the right of the event, else left.
      let left = rect.right + POPOVER_MARGIN;
      if (left + POPOVER_WIDTH > vw - POPOVER_MARGIN) {
        left = rect.left - POPOVER_WIDTH - POPOVER_MARGIN;
      }
      // If neither side fits (narrow viewport), centre horizontally.
      if (left < POPOVER_MARGIN) {
        left = clamp((vw - POPOVER_WIDTH) / 2, POPOVER_MARGIN, vw - POPOVER_WIDTH - POPOVER_MARGIN);
      }

      let top = rect.top;
      if (top + popHeight > vh - POPOVER_MARGIN) {
        top = vh - popHeight - POPOVER_MARGIN;
      }
      top = Math.max(POPOVER_MARGIN, top);

      setPos({ top, left });
    }

    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [data.anchorRect]);

  // Close on outside click / ESC
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function handleClick(e: MouseEvent) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node)) onClose();
    }
    window.addEventListener("keydown", handleKey);
    // Defer one tick — otherwise the click that opened us closes us too.
    const t = window.setTimeout(() => window.addEventListener("mousedown", handleClick), 0);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("mousedown", handleClick);
      window.clearTimeout(t);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const body = (
    <div
      ref={ref}
      role="dialog"
      aria-label={data.title}
      className="fixed z-50 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
      style={{
        width: POPOVER_WIDTH,
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
      }}
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-sm shrink-0"
            style={{ backgroundColor: data.sourceColor }}
          />
          <span className="text-xs font-medium text-slate-500 truncate">
            {data.sourceLabel}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          {data.isEditable && data.onEdit && (
            <button
              onClick={data.onEdit}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              aria-label="Edit event"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          {data.isEditable && data.onDelete && (
            <button
              onClick={data.onDelete}
              className="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-600"
              aria-label="Delete event"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-4 space-y-2">
        <h3 className="text-base font-semibold text-slate-900 break-words">{data.title}</h3>

        {data.start && (
          <p className="text-sm text-slate-500">
            {data.start.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            {!data.allDay && (
              <span className="ml-1">
                ·{" "}
                {data.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                {data.end && (
                  <> – {data.end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</>
                )}
              </span>
            )}
          </p>
        )}

        {data.location && (
          <p className="text-sm text-slate-600">📍 {data.location}</p>
        )}

        {data.description && (
          <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">
            {data.description}
          </p>
        )}

        {data.href && !data.isEditable && (
          <a
            href={data.href}
            className="inline-block mt-1 text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            View details →
          </a>
        )}
      </div>
    </div>
  );

  return createPortal(body, document.body);
}
