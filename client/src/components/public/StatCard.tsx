import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  icon: LucideIcon;
  value: string | number;
  label: string;
  helper: string;
};

export default function StatCard({ icon: Icon, value, label, helper }: StatCardProps) {
  return (
    <div className="flex h-full min-w-0 flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-center shadow-sm transition duration-200 md:flex-row md:gap-4 md:text-left sm:hover:-translate-y-0.5 sm:hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-900">
        <Icon size={24} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col items-center md:flex-1 md:items-start">
        <strong className="whitespace-nowrap text-3xl font-bold leading-tight tracking-tight text-red-900 md:text-2xl lg:text-3xl">
          {value}
        </strong>
        <span className="mt-1 text-sm font-medium leading-tight text-gray-600">
          {label}
        </span>
        <span className="mt-1 text-xs leading-relaxed text-gray-500">
          {helper}
        </span>
      </div>
    </div>
  );
}
