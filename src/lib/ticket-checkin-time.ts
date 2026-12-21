const WIB_TIMEZONE = "Asia/Jakarta";

/**
 * Format an ISO check-in timestamp into WIB time (`HH:mm WIB` or `HH:mm:ss WIB`).
 */
export function formatCheckInTimeWib(
  isoValue: string | null | undefined,
  options?: { withSeconds?: boolean },
): string | null {
  const raw = isoValue?.trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;

  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    ...(options?.withSeconds ? { second: "2-digit" } : {}),
    hourCycle: "h23",
  }).format(parsed);

  return `${formatted.replace(/\./g, ":")} WIB`;
}

/**
 * Format an ISO check-in timestamp into WIB date + time (`21 Des 2026, 08:45 WIB`).
 */
export function formatCheckInDateTimeWib(
  isoValue: string | null | undefined,
): string | null {
  const raw = isoValue?.trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;

  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
  const timeLabel = formatCheckInTimeWib(raw);

  return timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel;
}
