import { isJournalMood, journalMoods } from "./organization";
import styles from "./journal.module.css";

export function JournalLabels({ mood, tags, favorite }: {
  mood?: string | null;
  tags?: string[];
  favorite?: boolean;
}) {
  if (!mood && !tags?.length && !favorite) return null;
  return (
    <span className={styles.entryLabels}>
      {isJournalMood(mood) && <span className={styles.moodLabel}>{journalMoods[mood]}</span>}
      {tags?.map((tag) => <span className={styles.tag} key={tag}>{tag}</span>)}
      {favorite && <span className={styles.favoriteLabel}><span aria-hidden="true">★</span> Favorite</span>}
    </span>
  );
}
