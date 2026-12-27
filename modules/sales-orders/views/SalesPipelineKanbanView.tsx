"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { DollarSign, Calendar, User, ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { useMediaQuery } from "@/hooks/useMediaQuery";

interface Stage {
  id: string;
  name: string;
  color: string | null;
  order_index: number | null;
}

interface SalesOrder {
  id: string;
  so_number: string;
  status: string;
  stage_id: string | null;
  total: number;
  currency: string;
  delivery_date: string | null;
  priority: string | null;
  contacts?: { name: string } | null;
}

interface Props {
  stages: Stage[];
  initialOrders: SalesOrder[];
}

const PRIORITY_COLOR: Record<string, string> = {
  urgent: "bg-red-100 text-red-700 border-red-200",
  high:   "bg-orange-100 text-orange-700 border-orange-200",
  normal: "bg-slate-100 text-slate-600 border-slate-200",
  low:    "bg-green-100 text-green-700 border-green-200",
};

const STATUS_COLOR: Record<string, string> = {
  draft:       "bg-slate-100 text-slate-600",
  confirmed:   "bg-blue-100 text-blue-700",
  processing:  "bg-indigo-100 text-indigo-700",
  shipped:     "bg-purple-100 text-purple-700",
  delivered:   "bg-emerald-100 text-emerald-700",
  cancelled:   "bg-red-100 text-red-600",
};

const STAGE_HEADER_COLORS = [
  "from-indigo-500 to-indigo-600",
  "from-sky-500 to-sky-600",
  "from-violet-500 to-violet-600",
  "from-emerald-500 to-emerald-600",
  "from-amber-500 to-amber-600",
  "from-rose-500 to-rose-600",
];

export function SalesPipelineKanbanView({ stages, initialOrders }: Props) {
  const supabase = createClient();
  const [orders, setOrders] = useState<SalesOrder[]>(initialOrders);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const isDesktop = useMediaQuery("(min-width: 768px)");
  // On mobile, the first non-empty stage is expanded by default.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const UNASSIGNED_ID = "__unassigned__";

  const allColumns = [
    { id: UNASSIGNED_ID, name: "Unassigned", color: "#94a3b8", order_index: -1 },
    ...stages,
  ];

  function getColumnOrders(stageId: string) {
    if (stageId === UNASSIGNED_ID) return orders.filter((o) => !o.stage_id);
    return orders.filter((o) => o.stage_id === stageId);
  }

  function getColumnTotal(stageId: string) {
    return getColumnOrders(stageId).reduce((s, o) => s + (o.total ?? 0), 0);
  }

  async function moveOrder(orderId: string, targetStageId: string) {
    const newStageId = targetStageId === UNASSIGNED_ID ? null : targetStageId;
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, stage_id: newStageId } : o))
    );
    const { error } = await supabase
      .from("sales_orders")
      .update({ stage_id: newStageId })
      .eq("id", orderId);
    if (error) {
      toast.error("Failed to move order");
      setOrders(initialOrders);
    }
  }

  function onDragStart(orderId: string) {
    setDragging(orderId);
  }

  function onDragOver(e: React.DragEvent, stageId: string) {
    e.preventDefault();
    setDragOver(stageId);
  }

  function onDrop(stageId: string) {
    if (dragging) moveOrder(dragging, stageId);
    setDragging(null);
    setDragOver(null);
  }

  const fmt = new Intl.NumberFormat("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  // ── Empty state: no stages configured ──────────────────────────────────
  if (stages.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-700">
          No sales-order stages configured yet.
        </p>
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
          Pipeline stages let you drag sales orders from quote to delivery. Set up your first
          stages and the kanban board will appear here.
        </p>
        <Link
          href="/dashboard/settings/pipeline"
          className="mt-4 inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-3 py-2"
        >
          Configure stages <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  // ── Mobile: vertical accordion ─────────────────────────────────────────
  if (!isDesktop) {
    return (
      <div className="space-y-2">
        {allColumns.map((col, colIdx) => {
          const colOrders = getColumnOrders(col.id);
          const colTotal = getColumnTotal(col.id);
          const gradient = STAGE_HEADER_COLORS[colIdx % STAGE_HEADER_COLORS.length];
          // Auto-expand the first stage with cards (only if user hasn't explicitly set state).
          const userSet = col.id in expanded;
          const autoOpen = !userSet && colIdx === 0 && colOrders.length > 0;
          const isOpen = userSet ? expanded[col.id] : autoOpen;

          return (
            <div key={col.id} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setExpanded((p) => ({ ...p, [col.id]: !isOpen }))
                }
                className={cn(
                  "flex w-full items-center justify-between px-4 py-3 bg-gradient-to-r text-white",
                  gradient
                )}
                aria-expanded={isOpen}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-bold shrink-0">
                    {colOrders.length}
                  </span>
                  <span className="font-semibold text-sm truncate">{col.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-white/85 tabular-nums">
                    {colOrders[0]?.currency ?? "MYR"} {fmt.format(colTotal)}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-white/80" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-white/80" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="p-3 space-y-2 bg-slate-50/50">
                  {colOrders.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      No orders in this stage.
                    </p>
                  ) : (
                    colOrders.map((order) => {
                      const isOverdue =
                        order.delivery_date &&
                        new Date(order.delivery_date) < new Date() &&
                        !["delivered", "cancelled"].includes(order.status);

                      return (
                        <div
                          key={order.id}
                          className={cn(
                            "bg-white rounded-xl border border-slate-200 p-3 shadow-sm",
                            isOverdue && "border-red-200"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <Link
                              href={`/dashboard/sales-orders/${order.id}`}
                              className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
                            >
                              {order.so_number}
                            </Link>
                            {order.priority && order.priority !== "normal" && (
                              <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded border", PRIORITY_COLOR[order.priority])}>
                                {order.priority.toUpperCase()}
                              </span>
                            )}
                          </div>

                          {order.contacts?.name && (
                            <div className="flex items-center gap-1 text-xs text-slate-500 mb-1.5">
                              <User className="h-3 w-3" />
                              {order.contacts.name}
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                              <DollarSign className="h-3 w-3 text-slate-400" />
                              {order.currency} {fmt.format(order.total ?? 0)}
                            </div>
                            {order.delivery_date && (
                              <div className={cn("flex items-center gap-1 text-[10px]", isOverdue ? "text-red-500 font-semibold" : "text-slate-400")}>
                                <Calendar className="h-3 w-3" />
                                {format(new Date(order.delivery_date), "d MMM")}
                              </div>
                            )}
                          </div>

                          {/* Move-to-stage select (replaces drag-drop on touch) */}
                          <div className="mt-2 flex items-center gap-2">
                            <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0", STATUS_COLOR[order.status] ?? "bg-slate-100 text-slate-600")}>
                              {order.status}
                            </span>
                            <select
                              value={order.stage_id ?? UNASSIGNED_ID}
                              onChange={(e) => moveOrder(order.id, e.target.value)}
                              className="ml-auto text-[11px] rounded-lg border border-slate-200 bg-white px-2 py-1 min-h-[36px] max-w-[160px]"
                              aria-label="Move to stage"
                            >
                              {allColumns.map((c) => (
                                <option key={c.id} value={c.id}>
                                  → {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}

        <Link
          href="/dashboard/settings/pipeline"
          className="flex items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-200 p-4 text-xs text-indigo-500 hover:text-indigo-700 font-medium"
        >
          Configure pipeline stages <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  // ── Desktop: horizontal kanban (original) ──────────────────────────────
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {allColumns.map((col, colIdx) => {
        const colOrders = getColumnOrders(col.id);
        const colTotal = getColumnTotal(col.id);
        const gradient = STAGE_HEADER_COLORS[colIdx % STAGE_HEADER_COLORS.length];
        const isOver = dragOver === col.id;

        return (
          <div
            key={col.id}
            className={cn(
              "flex flex-col rounded-2xl border bg-slate-50/80 min-w-[280px] w-[280px] shrink-0 transition-colors",
              isOver ? "border-indigo-400 bg-indigo-50/40" : "border-slate-200"
            )}
            onDragOver={(e) => onDragOver(e, col.id)}
            onDrop={() => onDrop(col.id)}
          >
            {/* Column header */}
            <div className={`rounded-t-2xl bg-gradient-to-r ${gradient} px-4 py-3`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-white">{col.name}</span>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs text-white font-medium">
                  {colOrders.length}
                </span>
              </div>
              <p className="text-xs text-white/70 mt-0.5">{colOrders[0]?.currency ?? "MYR"} {fmt.format(colTotal)}</p>
            </div>

            {/* Cards */}
            <div className="flex flex-col gap-2 p-3 flex-1 min-h-[120px]">
              {colOrders.map((order) => {
                const isOverdue =
                  order.delivery_date &&
                  new Date(order.delivery_date) < new Date() &&
                  !["delivered", "cancelled"].includes(order.status);

                return (
                  <div
                    key={order.id}
                    draggable
                    onDragStart={() => onDragStart(order.id)}
                    className={cn(
                      "bg-white rounded-xl border border-slate-200 p-3 shadow-sm cursor-grab active:cursor-grabbing select-none",
                      dragging === order.id && "opacity-50",
                      isOverdue && "border-red-200"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <Link
                        href={`/dashboard/sales-orders/${order.id}`}
                        className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {order.so_number}
                      </Link>
                      {order.priority && order.priority !== "normal" && (
                        <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded border", PRIORITY_COLOR[order.priority])}>
                          {order.priority.toUpperCase()}
                        </span>
                      )}
                    </div>

                    {order.contacts?.name && (
                      <div className="flex items-center gap-1 text-xs text-slate-500 mb-1.5">
                        <User className="h-3 w-3" />
                        {order.contacts.name}
                      </div>
                    )}

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                        <DollarSign className="h-3 w-3 text-slate-400" />
                        {order.currency} {fmt.format(order.total ?? 0)}
                      </div>
                      {order.delivery_date && (
                        <div className={cn("flex items-center gap-1 text-[10px]", isOverdue ? "text-red-500 font-semibold" : "text-slate-400")}>
                          <Calendar className="h-3 w-3" />
                          {format(new Date(order.delivery_date), "d MMM")}
                          {isOverdue && " (overdue)"}
                        </div>
                      )}
                    </div>

                    <div className="mt-2">
                      <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium", STATUS_COLOR[order.status] ?? "bg-slate-100 text-slate-600")}>
                        {order.status}
                      </span>
                    </div>
                  </div>
                );
              })}

              {colOrders.length === 0 && (
                <div className={cn(
                  "flex-1 flex items-center justify-center rounded-xl border-2 border-dashed text-xs text-slate-400 min-h-[80px]",
                  isOver ? "border-indigo-300 text-indigo-400" : "border-slate-200"
                )}>
                  Drop order here
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Link to configure pipeline stages */}
      <div className="flex flex-col items-center justify-center min-w-[180px] w-[180px] shrink-0 rounded-2xl border-2 border-dashed border-slate-200 p-4 gap-2">
        <p className="text-xs text-slate-400 text-center">Configure pipeline stages in Settings</p>
        <Link
          href="/dashboard/settings/pipeline"
          className="flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-700 font-medium"
        >
          Settings <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}
