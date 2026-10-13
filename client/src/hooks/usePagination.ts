import { useState } from "react";
import type { HeadPagination } from "../types/headWorkspace";

/** Client-side pagination; the page is clamped so shrinking result sets never show an empty page. */
export function usePagination<T>(items: T[], pageSize = 10) {
  const [requestedPage, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const pagination: HeadPagination = { page, pageSize, total: items.length, totalPages };
  return { pagination, setPage, pageItems: items.slice((page - 1) * pageSize, page * pageSize) };
}
