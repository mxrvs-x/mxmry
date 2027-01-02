import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { journalLoadError, requireJournalClient } from "../data";
import { formatJournalDate, isJournalDate, todayJournalDate } from "../dates";
import journalStyles from "../journal.module.css";
import JournalLoading from "../loading";
import styles from "./statistics.module.css";

export const metadata: Metadata = { title: "Journal statistics | mxmry" };

const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const number = new Intl.NumberFormat("en");
const percentage = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

type Statistics = {
  tracking_start: string | null;
  entry_count: number;
  word_count: number;
  completed_days: number;
  missed_days: number;
  current_streak: number;
  longest_streak: number;
  month_completed_days: number;
  month_tracked_days: number;
  year_completed_days: number;
  year_tracked_days: number;
};

function shiftMonth(firstDay: string, direction: number) {
  const date = new Date(firstDay);
  date.setUTCMonth(date.getUTCMonth() + direction);
  return date.toISOString().slice(0, 7);
}

function CompletionRate({ title, completed, tracked }: { title: string; completed: number; tracked: number }) {
  return (
    <div className={styles.rate}>
      <h3>{title}</h3>
      {tracked > 0 ? (
        <>
          <p className={styles.percentage}>{percentage.format(completed / tracked)}</p>
          <progress aria-label={`${title} completion`} value={completed} max={tracked} />
          <p>{number.format(completed)} of {number.format(tracked)} tracked days completed</p>
        </>
      ) : <p>No tracked days in this period.</p>}
    </div>
  );
}

export default function JournalStatisticsPage({ searchParams }: PageProps<"/journal/statistics">) {
  return (
    <>
      <div className={journalStyles.heading}><h1>Journal statistics</h1></div>
      <Suspense fallback={<JournalLoading />}>
        <JournalStatistics searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function JournalStatistics({ searchParams }: Pick<PageProps<"/journal/statistics">, "searchParams">) {
  const supabase = await requireJournalClient();
  const { month } = await searchParams;
  const today = todayJournalDate();
  const currentMonth = today.slice(0, 7);
  const selected = typeof month === "string" && isJournalDate(`${month}-01`) && month <= currentMonth ? month : currentMonth;
  const firstDay = `${selected}-01`;
  const { data, error } = await supabase.rpc("journal_statistics", { p_month: firstDay, p_today: today }).single();
  const statistics = data as Statistics | null;

  if (error || !statistics) {
    const message = error?.code === "PGRST202" || error?.code === "42883"
      ? "Apply the journal statistics migration in Supabase, then reload."
      : journalLoadError(error?.code ?? "", "We couldn’t load your journal statistics. Please try again.");
    return <p className="form-error" role="alert">{message}</p>;
  }

  if (!statistics.tracking_start) {
    return (
      <>
        <p>Statistics appear after you save an entry dated today or earlier.</p>
        <Link className="primary-link" href="/journal/new">Write entry</Link>
      </>
    );
  }

  const metrics = [
    ["Current streak", statistics.current_streak, true],
    ["Longest streak", statistics.longest_streak, true],
    ["Completed days", statistics.completed_days, false],
    ["Missed days", statistics.missed_days, false],
    ["Entries", statistics.entry_count, false],
    ["Words written", statistics.word_count, false],
  ] as const;

  return (
    <>
      <section aria-labelledby="journal-totals">
        <h2 id="journal-totals">All time</h2>
        <p className={styles.note}>
          Tracking since <time dateTime={statistics.tracking_start}>{formatJournalDate(statistics.tracking_start)}</time>.
          {" "}Totals cover drafts and completed entries dated through today.
        </p>
        <dl className={styles.metrics}>
          {metrics.map(([label, value, streak]) => (
            <div key={label} className={styles.metric}>
              <dt>{label}</dt>
              <dd>{number.format(value)}{streak && <span> {value === 1 ? "day" : "days"}</span>}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={styles.completion} aria-labelledby="completion-rates">
        <div className={styles.periodHeader}>
          <h2 id="completion-rates">Completion rates</h2>
          <nav className={journalStyles.actions} aria-label="Statistics months">
            {selected > statistics.tracking_start.slice(0, 7) && (
              <Link className={journalStyles.secondaryButton} href={`/journal/statistics?month=${shiftMonth(firstDay, -1)}`}
                prefetch={false} scroll={false}>Previous month</Link>
            )}
            {selected < currentMonth && (
              <>
                <Link className={journalStyles.secondaryButton} href={`/journal/statistics?month=${shiftMonth(firstDay, 1)}`}
                  prefetch={false} scroll={false}>Next month</Link>
                <Link href="/journal/statistics" prefetch={false} scroll={false}>This month</Link>
              </>
            )}
          </nav>
        </div>
        <div className={styles.rates}>
          <CompletionRate title={monthLabel.format(new Date(firstDay))} completed={statistics.month_completed_days}
            tracked={statistics.month_tracked_days} />
          <CompletionRate title={selected.slice(0, 4)} completed={statistics.year_completed_days}
            tracked={statistics.year_tracked_days} />
        </div>
        <p className={styles.note}>Each date counts once. Today counts toward the rate once you complete an entry.</p>
      </section>
    </>
  );
}
