import { useCallback, useEffect, useState } from "react";
import { api, ApiError, errorMessage } from "../../api";
import type { Health, Meeting } from "../../api";
import { addDays, dayKey, monthBounds, startOf } from "../../dates";

/** Cancellation keeps older responses from overwriting a newly selected month. */
export function useWorkspaceData(month: string, onLogout: () => void) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [allUpcoming, setUpcoming] = useState<Meeting[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [epoch, setEpoch] = useState(0);
  const refresh = useCallback(() => setEpoch(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    const { from, to } = monthBounds(month);
    const today = startOf(dayKey(new Date()));
    Promise.all([api.list(from, to, signal), api.list(today, addDays(today, 60), signal)])
      .then(([monthly, upcoming]) => {
        if (signal.aborted) return;
        setMeetings(monthly);
        setUpcoming(upcoming);
      })
      .catch(e => {
        if (signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) onLogout();
        else {
          setError(errorMessage(e));
          setMeetings([]);
          setUpcoming([]);
        }
      })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    api.health(signal).then(value => {
      if (!signal.aborted) setHealth(value);
    }).catch(() => {
      if (!signal.aborted) setHealth(null);
    });
    return () => controller.abort();
  }, [month, epoch, onLogout]);

  const upcoming = allUpcoming
    .filter(meeting => meeting.status === "scheduled" && +new Date(meeting.endsAt) > Date.now())
    .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));

  return { meetings, upcoming, health, loading, error, refresh, mediaReady: health?.media === "configured" };
}
