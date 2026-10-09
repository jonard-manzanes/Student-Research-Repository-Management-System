// Presentation state only. This is not a Department Head API contract.
export type HeadResource<T> = {
  data?: T;
  isLoading?: boolean;
  error?: string;
  onRetry?: () => void;
};
