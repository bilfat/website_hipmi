"use client";

import { Clock } from "lucide-react";

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function parseTimeParts(value?: string | null): { hour: string; minute: string } {
  const raw = (value ?? "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return { hour: "", minute: "" };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hour: String(h).padStart(2, "0"),
    minute: String(m).padStart(2, "0"),
  };
}

interface Time24InputProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * OS-independent 24-hour time picker (`00:00` – `23:59`) so Chrome/Safari/Edge
 * on `en-US` systems never render AM/PM selectors.
 */
export function Time24Input({
  value,
  onChange,
  required = false,
  disabled = false,
  className = "",
}: Time24InputProps) {
  const { hour, minute } = parseTimeParts(value);

  const handleHourChange = (nextHour: string) => {
    if (!nextHour) {
      onChange("");
      return;
    }
    onChange(`${nextHour}:${minute || "00"}`);
  };

  const handleMinuteChange = (nextMinute: string) => {
    if (!nextMinute) {
      onChange("");
      return;
    }
    onChange(`${hour || "09"}:${nextMinute}`);
  };

  return (
    <div
      className={`min-h-[42px] px-3 py-1.5 rounded-xl bg-white border border-[#E9E1DC] focus-within:border-brand-burgundy focus-within:ring-2 focus-within:ring-brand-burgundy/20 flex items-center gap-1.5 text-wine-950 ${
        disabled ? "opacity-60 cursor-not-allowed bg-[#FAF6F3]" : ""
      } ${className}`}
    >
      <Clock className="w-3.5 h-3.5 text-neutral-muted shrink-0" />
      <select
        aria-label="Jam (24 jam)"
        required={required}
        disabled={disabled}
        value={hour}
        onChange={(e) => handleHourChange(e.target.value)}
        className="bg-transparent font-mono text-xs sm:text-sm font-semibold text-wine-950 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
      >
        {(!required || !hour) && <option value="">--</option>}
        {HOURS_24.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="font-mono font-bold text-wine-950/70 select-none">:</span>
      <select
        aria-label="Menit"
        required={required}
        disabled={disabled}
        value={minute}
        onChange={(e) => handleMinuteChange(e.target.value)}
        className="bg-transparent font-mono text-xs sm:text-sm font-semibold text-wine-950 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
      >
        {(!required || !minute) && <option value="">--</option>}
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <span className="ml-auto text-[10px] font-mono font-semibold text-neutral-muted select-none">
        WIB
      </span>
    </div>
  );
}

interface DateTime24InputProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Splits a `YYYY-MM-DDTHH:mm` timestamp into a date picker + 24-hour `Time24Input`
 * so datetime fields never display browser AM/PM pickers.
 */
export function DateTime24Input({
  value,
  onChange,
  required = false,
  disabled = false,
  className = "",
}: DateTime24InputProps) {
  const raw = (value ?? "").trim();
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : "";
  const timeMatch = raw.match(/T(\d{2}:\d{2})/);
  const timePart = timeMatch ? timeMatch[1] : "";

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${timePart || "09:00"}`);
  };

  const handleTimeChange = (nextTime: string) => {
    if (!datePart) {
      if (!nextTime) {
        onChange("");
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      onChange(`${today}T${nextTime}`);
      return;
    }
    if (!nextTime) {
      onChange(`${datePart}T00:00`);
      return;
    }
    onChange(`${datePart}T${nextTime}`);
  };

  return (
    <div className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${className}`}>
      <input
        type="date"
        required={required}
        disabled={disabled}
        value={datePart}
        onChange={(e) => handleDateChange(e.target.value)}
        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs sm:text-sm text-wine-950 font-mono focus:outline-none focus:border-brand-burgundy disabled:opacity-60"
      />
      <Time24Input
        value={timePart}
        onChange={handleTimeChange}
        required={required && Boolean(datePart)}
        disabled={disabled}
        className="sm:w-[155px] shrink-0"
      />
    </div>
  );
}
