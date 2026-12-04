import {
  measurementGroups,
  measurementSources,
  SITE_MEASUREMENT_DATASET,
} from "../lib/site-measurement.ts";

const thresholds = { lcp: 2500, inp: 200, cls: 0.1 };
const minimumObservations = 30;
const duration = process.argv[2] ?? "28";
const days = ["7", "28", "56"].includes(duration) ? Number(duration) : null;
const read = process.argv[3] === "--read";
if (!days || process.argv.length > 4 || (process.argv[3] && !read)) {
  throw new Error("Usage: node scripts/site-measurement-report.mjs [7|28|56] [--read]");
}
const predicate = `FROM ${SITE_MEASUREMENT_DATASET} WHERE timestamp >= NOW() - INTERVAL '${days}' DAY`;
const counts = `count() AS observations, sum(_sample_interval) AS estimated_events`;
const queries = {
  entries: `SELECT blob2 AS page_group, blob3 AS source, ${counts} ${predicate}
    AND blob1 = 'entry' GROUP BY page_group, source ORDER BY page_group, source`,
  vitals: `SELECT blob1 AS metric, blob2 AS page_group, count() AS observations,
    quantileExactWeighted(0.75)(double1, _sample_interval) AS p75 ${predicate}
    AND blob1 IN ('lcp', 'inp', 'cls', 'room_ready') GROUP BY metric, page_group ORDER BY metric, page_group`,
  actions: `SELECT blob1 AS action, blob2 AS page_group, ${counts} ${predicate}
    AND blob1 IN ('project_open', 'artifact_click', 'speaker_copy', 'room_open', 'room_fallback', 'rig_open')
    GROUP BY action, page_group ORDER BY action, page_group`,
};

if (!read) {
  console.log(JSON.stringify({ mode: "query-preview", days, minimumObservations, queries }, null, 2));
} else {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_ANALYTICS_READ_TOKEN;
  if (!/^[a-f0-9]{32}$/u.test(account ?? "") || !token) {
    throw new Error("Set the account ID and the owner’s Account Analytics read token locally.");
  }
  const readRows = async (query) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: `${query} LIMIT 100 FORMAT JSON`,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Analytics Engine query failed (HTTP ${response.status}). Check dataset availability and token scope.`);
    const result = await response.json();
    if (!Array.isArray(result.data)) throw new Error("Unexpected aggregate response.");
    return result.data;
  };
  const report = {};
  for (const [section, query] of Object.entries(queries)) {
    const rows = await readRows(query);
    report[section] = rows.flatMap((row) => {
      const observations = Number(row.observations);
      if (!measurementGroups.includes(row.page_group) || !Number.isSafeInteger(observations) || observations < 0) return [];
      const status = observations < minimumObservations ? "insufficient_data" : "measured";
      const common = { group: row.page_group, observations, status };
      if (section === "vitals" && [...Object.keys(thresholds), "room_ready"].includes(row.metric)) {
        const candidate = Number(row.p75);
        const p75 = status === "measured" && Number.isFinite(candidate) && candidate >= 0 ? candidate : null;
        return [{ ...common, metric: row.metric, p75, unit: row.metric === "cls" ? "score" : "ms", target: thresholds[row.metric] ?? null }];
      }
      const allowedActions = ["project_open", "artifact_click", "speaker_copy", "room_open", "room_fallback", "rig_open"];
      if (section === "entries" && !measurementSources.includes(row.source)) return [];
      if (section === "actions" && !allowedActions.includes(row.action)) return [];
      const estimate = Number(row.estimated_events);
      return [{
        ...common,
        ...(section === "entries" ? { source: row.source } : { action: row.action }),
        estimatedEvents: status === "measured" && Number.isSafeInteger(estimate) && estimate >= observations ? estimate : null,
      }];
    });
  }
  console.log(JSON.stringify({
    days,
    minimumObservations,
    status: Object.values(report).some((rows) => rows.some(({ status }) => status === "measured")) ? "measured" : "insufficient_data",
    unit: "opted-in events, not people or journeys",
    ...report,
  }, null, 2));
}
