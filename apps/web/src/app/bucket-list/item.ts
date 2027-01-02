export const bucketTitleLimit = 200;
export const bucketCategoryLimit = 80;

export const bucketStatuses = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  on_hold: "On Hold",
  cancelled: "Cancelled",
};

export const bucketPriorities = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export type BucketStatus = keyof typeof bucketStatuses;
export type BucketPriority = keyof typeof bucketPriorities;
export type BucketCategory = { id: string; name: string; revision: number };

export type BucketItemFields = {
  title: string;
  category_id: string;
  description: string;
  motivation: string;
  notes: string;
  date_added: string;
  target_date: string;
  completion_date: string;
  priority: BucketPriority;
  status: BucketStatus;
};

export type BucketTarget = { id: string; ownerId: string; revision: number | null };

export function isBucketStatus(value: string): value is BucketStatus {
  return Object.hasOwn(bucketStatuses, value);
}

export function isBucketPriority(value: string): value is BucketPriority {
  return Object.hasOwn(bucketPriorities, value);
}
