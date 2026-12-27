const API_BASE = import.meta.env.VITE_API_BASE || "/api";

async function getJson(path: string, init?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, init);

  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = `${message} - ${data.detail}`;
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }

  if (res.status === 204) return null; // nothing to read, for example after a delete
  return res.json();
}

export const api = {
  /** One satellite tile as a picture, and which provider to credit for it. */
  getTile: async (z: number, x: number, y: number): Promise<{ blob: Blob; provider: string }> => {
    const res = await fetch(`${API_BASE}/tiles/${z}/${x}/${y}`);
    if (!res.ok) throw new Error(`Request failed: ${res.status}`);
    return { blob: await res.blob(), provider: res.headers.get("X-Tile-Provider") ?? "world" };
  },

  // Metrics
  getSummary: () => getJson("/metrics/summary"),
  getMonthlyVolume: () => getJson("/metrics/monthly-volume"),

  // Activities
  getActivities: (limit = 500) => getJson(`/activities?limit=${limit}`),
  getProfiles: (limit = 16) => getJson(`/activities/profiles?limit=${limit}`),
  garminReadDetails: (limit = 25) => getJson(`/garmin/read-details?limit=${limit}`, { method: "POST" }),
  getRoutes: () => getJson("/activities/routes"),
  getIndoor: () => getJson("/activities/indoor"),
  getOther: () => getJson("/activities/other"),
  getFirsts: () => getJson("/activities/firsts"),
  getStars: () => getJson("/stars"),
  getBadges: () => getJson("/badges"),
  setReward: (name: string, cost: number, counts: "children" | "all" = "children") =>
    getJson("/family/reward", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, cost, counts }) }),
  clearReward: () => getJson("/family/reward", { method: "DELETE" }),
  redeemReward: () => getJson("/family/reward/redeem", { method: "POST" }),
  giveBonus: (userId: number, note: string) =>
    getJson(`/family/${userId}/bonus`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note: note || null }) }),
  getChallenges: () => getJson("/challenges"),
  createChallenge: (body: object) =>
    getJson("/challenges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  updateChallenge: (id: number, body: object) =>
    getJson(`/challenges/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  deleteChallenge: (id: number) => getJson(`/challenges/${id}`, { method: "DELETE" }),
  shareChallenge: (id: number) =>
    getJson(`/challenges/${id}/share`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }),
  unshareChallenge: (id: number) => getJson(`/challenges/${id}/share`, { method: "DELETE" }),
  logChallenge: (id: number, count: number) =>
    getJson(`/challenges/${id}/log`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ count }) }),
  getActivity: (id: number) => getJson(`/activities/${id}`),

  // Me, sources and family
  getMe: () => getJson("/me"),
  updateMe: (payload: { sharing_level?: "private" | "overview" | "all"; display_name?: string }) =>
    getJson("/me", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  garminConnect: (key: string) =>
    getJson("/garmin/key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    }),
  garminDisconnect: () => getJson("/garmin/connection", { method: "DELETE" }),
  getProfile: (activityId: number) => getJson(`/activities/${activityId}/profile`),
  getFamilyProfile: (userId: number, activityId: number) => getJson(`/family/${userId}/activities/${activityId}/profile`),
  runnaConnect: (url: string) =>
    getJson("/runna/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }),
  runnaSync: () => getJson("/runna/sync", { method: "POST" }),
  runnaDisconnect: () => getJson("/runna/link", { method: "DELETE" }),
  smashrunConnect: () => getJson("/smashrun/connect", { method: "POST" }),
  smashrunToken: (token: string) =>
    getJson("/smashrun/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }),
  smashrunDisconnect: () => getJson("/smashrun/connection", { method: "DELETE" }),
  getFamily: () => getJson("/family"),
  getPeople: () => getJson("/admin/users"),
  setChild: (userId: number, isChild: boolean) =>
    getJson(`/admin/users/${userId}/child`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_child: isChild }) }),
  setFamilyGoal: (targetKm: number | null) =>
    getJson("/family/goal", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target_km: targetKm }) }),
  getSplits: (activityId: number) => getJson(`/activities/${activityId}/splits`),
  getFamilySplits: (userId: number, activityId: number) => getJson(`/family/${userId}/activities/${activityId}/splits`),
  getFamilyActivity: (userId: number, activityId: number) => getJson(`/family/${userId}/activities/${activityId}`),

  // Planning
  getPlannedRuns: () => getJson("/planning"),
  getWeeklyConsistency: () => getJson("/planning/weekly-consistency"),
  evaluatePlanning: () => getJson("/planning/evaluate", { method: "POST" }),

  addPlannedRun: (payload: {
    planned_date: string;
    session_type: string;
    target_type: "time" | "distance";
    target_value: number;
    optional?: boolean;
    notes?: string;
  }) =>
    getJson("/planning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  markPlannedRunSkipped: (plannedRunId: number) =>
    getJson(`/planning/${plannedRunId}/mark-skipped`, {
      method: "POST",
    }),

  markPlannedRunRescheduled: (plannedRunId: number) =>
    getJson(`/planning/${plannedRunId}/mark-rescheduled`, {
      method: "POST",
    }),

  clearPlannedRunMatch: (plannedRunId: number) =>
    getJson(`/planning/${plannedRunId}/clear-match`, {
      method: "POST",
    }),

  matchActivityToPlannedRun: (plannedRunId: number, activityId: number) =>
    getJson(`/planning/${plannedRunId}/match-activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activity_id: activityId }),
    }),

  // Admin / drift
  getAdminStatus: () => getJson("/admin/status"),
  runIngest: () => getJson("/admin/ingest", { method: "POST" }),
  runPlanEval: () => getJson("/admin/recalculate-plan", { method: "POST" }),

updatePlannedRun: (id: number, payload: any) =>
  getJson(`/planning/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }),

deletePlannedRun: (id: number) =>
  getJson(`/planning/${id}`, {
    method: "DELETE",
  }),
};
