"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  selectedDate: Date;
  onDateSelect: (d: Date) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function MiniCalendar({ selectedDate, onDateSelect }: Props) {
  const [viewMonth, setViewMonth] = useState(new Date(selectedDate));

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const days: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-sm font-medium text-slate-700">
          {MONTH_NAMES[month]} {year}
        </span>
        <div className="flex gap-0.5">
          <button
            onClick={() => setViewMonth(new Date(year, month - 1, 1))}
            className="p-1 rounded hover:bg-slate-100"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setViewMonth(new Date(year, month + 1, 1))}
            className="p-1 rounded hover:bg-slate-100"
            aria-label="Next month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-0 text-center">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="text-[10px] font-medium text-slate-400 py-1">{d}</div>
        ))}
        {days.map((day, i) => {
          if (!day) return <div key={`e-${i}`} />;
          const d = new Date(year, month, day);
          const isToday = d.toDateString() === today.toDateString();
          const isSelected = d.toDateString() === selectedDate.toDateString();
          return (
            <button
              key={day}
              onClick={() => onDateSelect(d)}
              className={`text-[11px] w-7 h-7 rounded-full flex items-center justify-center mx-auto transition-all
                ${isSelected
                  ? "bg-blue-600 text-white"
                  : isToday
                    ? "bg-blue-100 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-100"}`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
