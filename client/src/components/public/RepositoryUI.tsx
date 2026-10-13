import type { ReactNode } from "react";
import { Breadcrumbs, type BreadcrumbItem } from "../Breadcrumbs";

export function PublicPageHeader({ title, description, breadcrumbs, children }: {
  title: string; description?: string; breadcrumbs?: BreadcrumbItem[]; children?: ReactNode;
}) {
  return <header className="public-page-header">
    {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
    <h1>{title}</h1>
    {description && <p>{description}</p>}
    {children}
  </header>;
}

/** Compact numbered pagination; windowed so long result sets stay on one line. */
export function PublicPagination({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  const numbers = Array.from({ length: pages }, (_, index) => index + 1)
    .filter(number => number === 1 || number === pages || Math.abs(number - page) <= 1);
  return <nav className="public-pagination" aria-label="Search results pages">
    <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button>
    {numbers.map((number, index) => <span key={number} className="public-pagination-item">
      {index > 0 && number - numbers[index - 1] > 1 && <span className="public-pagination-gap" aria-hidden="true">…</span>}
      <button type="button" aria-label={`Page ${number}`} aria-current={number === page ? "page" : undefined} onClick={() => onPage(number)}>{number}</button>
    </span>)}
    <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button>
  </nav>;
}

export function PublicSampleNotice() {
  return <p className="public-sample-notice">Public preview: research records shown here are fictional samples until the repository's public catalog is connected.</p>;
}
