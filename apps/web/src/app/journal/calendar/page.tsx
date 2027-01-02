import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { entryPageSize, journalLoadError, parseJournalPage, requireJournalClient } from "../data";
import { formatJournalDate, isJournalDate, todayJournalDate } from "../dates";
import journalStyles from "../journal.module.css";
import JournalLoading from "../loading";
import styles from "./calendar.module.css";

export const metadata: Metadata = { title: "Journal calendar | mxmry" };

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

function monthGrid(selected: string, today: string) {
  const month = selected.slice(0, 7);
  const firstDay = `${month}-01`;
  const first = new Date(firstDay);
  const last = new Date(first);
  last.setUTCMonth(first.getUTCMonth() + 1, 0);
  const offset = first.getUTCDay();
  const weeks = Array.from({ length: Math.ceil((offset + last.getUTCDate()) / 7) }, (_, week) =>
    weekdays.map((_, weekday) => {
      const day = week * 7 + weekday - offset + 1;
      return day >= 1 && day <= last.getUTCDate() ? day : null;
    }),
  );

  function nearbyMonth(step: number) {
    const target = new Date(first);
    target.setUTCMonth(first.getUTCMonth() + step);
    if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) return null;
    const day = target.toISOString().slice(0, 10);
    return today.startsWith(day.slice(0, 7)) ? today : day;
  }

  return { firstDay, month, weeks, label: monthLabel.format(first), previous: nearbyMonth(-1), next: nearbyMonth(1) };
}

function calendarLink(date: string, page = 1) {
  return `/journal/calendar?date=${date}${page > 1 ? `&page=${page}` : ""}`;
}

export default function JournalCalendarPage(props: PageProps<"/journal/calendar">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalCalendar {...props} />
    </Suspense>
  );
}

async function JournalCalendar({ searchParams }: PageProps<"/journal/calendar">) {
  const supabase = await requireJournalClient();
  const { date, page: pageParam } = await searchParams;
  const today = todayJournalDate();
  const selected = typeof date === "string" && isJournalDate(date) ? date : today;
  const grid = monthGrid(selected, today);
  const page = parseJournalPage(pageParam);
  const start = (page - 1) * entryPageSize;

  const [month, day] = await Promise.all([
    supabase.rpc("journal_calendar_days", { month_date: grid.firstDay }),
    supabase.from("journal_entries").select("id, title, status, archived_at").eq("journal_date", selected)
      .is("trashed_at", null)
      .order("updated_at", { ascending: false }).order("id", { ascending: false })
      .range(start, start + entryPageSize),
  ]);
  const days = new Map<string, "draft" | "completed">();
  if (Array.isArray(month.data)) {
    for (const row of month.data) {
      if (typeof row?.journal_date === "string" && (row.status === "draft" || row.status === "completed")) {
        days.set(row.journal_date, row.status);
      }
    }
  }
  const entries = day.data?.slice(0, entryPageSize) ?? [];
  const hasNext = (day.data?.length ?? 0) > entryPageSize;

  return (
    <>
      <div className={journalStyles.heading}>
        <h1>Journal calendar</h1>
        {selected !== today && <Link className={journalStyles.backLink} href="/journal/calendar" prefetch={false}>Today</Link>}
      </div>
      <div className={styles.layout}>
        <section className={styles.month} aria-labelledby="calendar-month">
          <div className={styles.monthHeader}>
            <h2 id="calendar-month">{grid.label}</h2>
            <nav className={styles.monthNavigation} aria-label="Calendar months">
              {grid.previous && <Link href={calendarLink(grid.previous)} aria-label="Previous month" prefetch={false} scroll={false}>‹</Link>}
              {grid.next && <Link href={calendarLink(grid.next)} aria-label="Next month" prefetch={false} scroll={false}>›</Link>}
            </nav>
          </div>
          <table className={styles.grid} aria-labelledby="calendar-month">
            <thead>
              <tr>
                {weekdays.map((weekday) => (
                  <th key={weekday} scope="col" aria-label={weekday}>{weekday.slice(0, 3)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.weeks.map((week, index) => (
                <tr key={index}>
                  {week.map((dayNumber, weekday) => {
                    if (dayNumber === null) return <td key={weekday} />;
                    const dayKey = `${grid.month}-${String(dayNumber).padStart(2, "0")}`;
                    const status = days.get(dayKey);
                    const statusLabel = status === "completed" ? "Completed" : status === "draft" ? "Drafts"
                      : month.error ? "Status unavailable" : "No entries";
                    const dayLabel = dayKey === today ? ", today" : dayKey > today ? ", future date" : "";

                    return (
                      <td key={weekday}>
                        <Link
                          className={styles.day}
                          href={calendarLink(dayKey)}
                          prefetch={false}
                          scroll={false}
                          data-today={dayKey === today || undefined}
                          data-future={dayKey > today || undefined}
                          aria-current={dayKey === selected ? "date" : undefined}
                          aria-label={`${formatJournalDate(dayKey)}, ${statusLabel}${dayLabel}`}
                        >
                          <span>{dayNumber}</span>
                          <span className={styles.marker} data-status={status} aria-hidden="true" />
                        </Link>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {month.error ? (
            <p className="form-error" role="alert">
              {month.error.code === "PGRST202"
                ? "Apply the calendar migration in Supabase to display day status."
                : "Day status is unavailable. Please try again."}
            </p>
          ) : (
            <ul className={styles.legend} aria-label="Calendar legend">
              <li><span className={styles.marker} data-status="completed" aria-hidden="true" />Completed</li>
              <li><span className={styles.marker} data-status="draft" aria-hidden="true" />Drafts only</li>
            </ul>
          )}
        </section>
        <section className={styles.entriesPanel} aria-labelledby="calendar-date">
          <h2 id="calendar-date" aria-live="polite"><time dateTime={selected}>{formatJournalDate(selected)}</time></h2>
          {day.error && <p className="form-error" role="alert">{journalLoadError(day.error.code)}</p>}
          {!day.error && (
            entries.length > 0 ? (
              <ul className={journalStyles.entries}>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <Link href={`/journal/${entry.id}`} prefetch={false}>
                      <strong>{entry.title || "Untitled entry"}</strong>
                      <span className={styles.entryStatus}>
                        {entry.status === "completed" ? "Completed" : "Draft"}{entry.archived_at ? " · Archived" : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className={styles.empty}>{page === 1 ? "No entries for this date yet." : "No entries on this page."}</p>
          )}
          {!day.error && (page > 1 || hasNext) && (
            <nav className={journalStyles.actions} aria-label="Entries for the selected date">
              {page > 1 && <Link href={calendarLink(selected, page - 1)} scroll={false}>Previous page</Link>}
              {hasNext && <Link href={calendarLink(selected, page + 1)} scroll={false}>Next page</Link>}
            </nav>
          )}
          <Link className="primary-link" href={`/journal/new?date=${selected}`} prefetch={false}>Write entry</Link>
        </section>
      </div>
    </>
  );
}
