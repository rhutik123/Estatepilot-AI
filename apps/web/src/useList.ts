import { useEffect, useState } from "react";
import { api, type Row } from "./api";
type Result = { items: Row[]; total: number };

export function useList(path: string, filters: object, revision: number) {
  const [response, setResponse] = useState<{ key: string; result: Result }>();
  const [error, setError] = useState("");
  const query = JSON.stringify(filters);
  // Never render the previous table's rows with the new table's columns.
  const requestKey = JSON.stringify([path, query, revision]);
  useEffect(() => {
    let stale = false;
    setError("");
    setResponse(undefined);
    if (!path) return;
    const timer = setTimeout(() => {
      api<Result>(path, JSON.parse(query))
        .then((r) => {
          if (!stale) setResponse({ key: requestKey, result: r });
        })
        .catch((e) => {
          if (!stale) setError(e.message);
        });
    }, 180);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [path, query, requestKey]);
  return {
    result: response?.key === requestKey ? response.result : undefined,
    error,
  };
}
