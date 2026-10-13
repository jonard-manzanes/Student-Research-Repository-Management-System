// Fixed reference time so sample records stay identical between page loads.
export const MOCK_NOW = "2026-10-14T09:00:00+08:00";

const pad = (value: number) => String(value).padStart(2, "0");

/** Formats an instant as an ISO string in Philippine time (UTC+8). */
function toManilaIso(date: Date) {
  const local = new Date(date.getTime() + 8 * 3600_000);
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:00+08:00`;
}

export function atTime(date: string, hour: number, minute = 0) {
  return `${date.slice(0, 10)}T${pad(hour)}:${pad(minute)}:00+08:00`;
}

export function addDays(value: string, days: number, hour?: number) {
  const base = new Date(value.length === 10 ? value + "T00:00:00+08:00" : value);
  const shifted = toManilaIso(new Date(base.getTime() + days * 86400_000));
  return hour === undefined ? shifted : atTime(shifted, hour, Math.abs(days * 7) % 60);
}

export function addMinutes(value: string, minutes: number) {
  return toManilaIso(new Date(new Date(value).getTime() + minutes * 60_000));
}
