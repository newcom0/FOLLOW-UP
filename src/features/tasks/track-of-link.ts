/** The track an address opens ("/projects/1?track=3"); not "no track" (0), which is not a track. */
export function trackIn(at: URL | null): number | null {
  const id = at && /^\/projects\/\d+\/?$/.test(at.pathname) ? Number(at.searchParams.get("track")) : 0;
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The task an address opens ("/tasks/4"). */
export function taskIn(at: URL | null): number | null {
  const id = at && /^\/tasks\/(\d+)\/?$/.exec(at.pathname)?.[1];
  return id ? Number(id) : null;
}
