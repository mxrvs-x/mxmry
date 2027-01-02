const manilaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const journalDateLabel = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

export function todayJournalDate() {
  return manilaDate.format(new Date());
}

export function isJournalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function formatJournalDate(date: string) {
  return journalDateLabel.format(new Date(date));
}
