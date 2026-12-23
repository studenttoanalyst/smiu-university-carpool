import type { Gender, TripSummary, VerificationStatus } from "@smiu/contract";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Contract DayOfWeek is 1..7 (1 = Monday, 7 = Sunday). */
export function todayDayOfWeek(date: Date = new Date()): number {
  const jsDay = date.getDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function dayShortName(day: number): string {
  return DAY_NAMES[day - 1] ?? `Day ${day}`;
}

export function formatTime12h(time?: string): string {
  if (!time) return "--:--";
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return time;
  const hour24 = Number(match[1]);
  const minutes = match[2]!;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, "0")}:${minutes} ${suffix}`;
}

export function formatTodayDate(date: Date = new Date()): string {
  return `Today, ${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`;
}

export function formatTripDayLabel(
  daysOfWeek: number[] | undefined,
  departureTime: string | undefined,
  date: Date = new Date(),
): string {
  const time = formatTime12h(departureTime);
  if (!daysOfWeek || daysOfWeek.length === 0) return time;
  const today = todayDayOfWeek(date);
  if (daysOfWeek.includes(today)) return `Today · ${time}`;
  return `${daysOfWeek.map(dayShortName).join(", ")} · ${time}`;
}

export function formatWeeklyDays(daysOfWeek: number[] | undefined): string {
  if (!daysOfWeek || daysOfWeek.length === 0) return "No days selected";
  if (daysOfWeek.length === 7) return "Every day";
  return daysOfWeek.map(dayShortName).join(", ");
}

export function initialsFromName(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return "?";
  const first = parts[0]![0] ?? "";
  const second = parts.length > 1 ? (parts[1]![0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}

export function formatDepartmentSemester(
  department?: string,
  semester?: string,
): string {
  const parts = [department, semester].filter(
    (part): part is string => part !== undefined && part.trim().length > 0,
  );
  return parts.length > 0 ? parts.join(" · ") : "No student details yet";
}

export function formatEligibility(
  gender: Gender | undefined,
  verificationStatus?: VerificationStatus,
): string {
  if (gender === "female") {
    return verificationStatus === "verified"
      ? "Female · Women-only & general trips"
      : "Female · General trips (verify ID for women-only)";
  }
  if (gender === "male") {
    return "Male · General trips";
  }
  return "General trips";
}

export function seatsLeft(trip: TripSummary): number {
  return Math.max(0, trip.seatsOffered - trip.seatsTaken);
}

export function formatPkr(amount: number): string {
  return `PKR ${amount}`;
}
