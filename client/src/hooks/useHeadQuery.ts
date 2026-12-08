import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type { HeadQuery } from "../types/headWorkspace";

export function useHeadQuery() {
  const [params, setParams] = useSearchParams();
  const query = useMemo<HeadQuery>(() => ({
    search: params.get("search") ?? params.get("q") ?? "", status: params.get("status") ?? "all",
    programId: params.get("programId") ?? "", year: params.get("year") ?? "", academicYear: params.get("academicYear") ?? "",
    from: params.get("from") ?? "", to: params.get("to") ?? "", type: params.get("type") ?? "all",
    page: Math.max(1, Number(params.get("page")) || 1), pageSize: [5,7,10,25,50].includes(Number(params.get('pageSize'))) ? Number(params.get('pageSize')) : 7,
  }), [params]);
  const [search, setSearch] = useState(query.search);
  useEffect(() => { const timer = window.setTimeout(() => setSearch(query.search), 350); return () => window.clearTimeout(timer); }, [query.search]);
  const key = JSON.stringify({ ...query, search });
  const requestQuery: HeadQuery = useMemo(() => JSON.parse(key), [key]);
  const update = useCallback((name: keyof HeadQuery, value: string | number) => {
    const next = new URLSearchParams(params);
    next.delete("q");
    if (value !== "" && value !== "all") next.set(name, String(value)); else next.delete(name);
    if (name !== "page") next.delete("page");
    setParams(next, { replace: true });
  }, [params, setParams]);
  const clear = useCallback(() => {
    const next = new URLSearchParams(params);
    ["search", "q", "status", "programId", "year", "academicYear", "from", "to", "page"].forEach(key => next.delete(key));
    setParams(next, { replace: true });
  }, [params, setParams]);
  return { query, requestQuery, update, clear };
}
