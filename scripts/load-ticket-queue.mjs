// Staging-only queue admission probe. It creates waiting-room sessions but no
// ticket reservations or emails. Run against a disposable staging event.
const base = process.env.TICKET_LOAD_BASE_URL;
const eventId = process.env.TICKET_LOAD_EVENT_ID;
const userCount = Number(process.env.TICKET_LOAD_USERS ?? 100);

if (process.env.TICKET_LOAD_STAGING !== "1" || !base || !eventId ||
    !Number.isInteger(userCount) || userCount < 1 || userCount > 1000) {
  throw new Error("Set TICKET_LOAD_STAGING=1, TICKET_LOAD_BASE_URL, TICKET_LOAD_EVENT_ID and TICKET_LOAD_USERS=1..1000");
}

const target = new URL(base);
if (target.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(target.hostname)) {
  throw new Error("Load test target must use HTTPS");
}

function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil((sorted.length - 1) * fraction)]);
}

async function join(index) {
  const started = performance.now();
  try {
    const response = await fetch(new URL("/api/v1/ticketing/queue", target), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event_id: eventId }),
    });
    const payload = await response.json();
    const cookieName = `hipmi_ticket_queue_${eventId}`;
    const cookie = response.headers.get("set-cookie")?.match(
      new RegExp(`${cookieName}=([a-f0-9]{64})`),
    )?.[1];
    return {
      index,
      status: response.status,
      queueStatus: payload?.data?.status ?? null,
      queueNumber: payload?.data?.queue_number ?? null,
      cookie: cookie ? `${cookieName}=${cookie}` : null,
      durationMs: performance.now() - started,
    };
  } catch {
    return { index, status: 0, queueStatus: null, queueNumber: null, cookie: null,
      durationMs: performance.now() - started };
  }
}

const joined = await Promise.all(Array.from({ length: userCount }, (_, index) => join(index)));
await new Promise((resolve) => setTimeout(resolve, 15_000));

const checked = await Promise.all(joined.filter((item) => item.cookie).map(async (item) => {
  const started = performance.now();
  try {
    const url = new URL("/api/v1/ticketing/queue", target);
    url.searchParams.set("event_id", eventId);
    const response = await fetch(url, { headers: { cookie: item.cookie } });
    const payload = await response.json();
    return { status: response.status, queueStatus: payload?.data?.status ?? null,
      durationMs: performance.now() - started };
  } catch {
    return { status: 0, queueStatus: null, durationMs: performance.now() - started };
  }
}));

const countBy = (items, key) => Object.fromEntries(
  [...new Set(items.map((item) => String(item[key])))].map((value) => [
    value, items.filter((item) => String(item[key]) === value).length,
  ]),
);
const timings = (items) => ({
  p50: percentile(items.map((item) => item.durationMs), 0.5),
  p95: percentile(items.map((item) => item.durationMs), 0.95),
  p99: percentile(items.map((item) => item.durationMs), 0.99),
});

console.log(JSON.stringify({
  users: userCount,
  joinHttp: countBy(joined, "status"),
  joinQueueStatus: countBy(joined, "queueStatus"),
  joinLatencyMs: timings(joined),
  cookiesReceived: joined.filter((item) => item.cookie).length,
  uniqueQueueNumbers: new Set(joined.map((item) => item.queueNumber).filter((value) => value !== null)).size,
  statusHttp: countBy(checked, "status"),
  statusQueueStatus: countBy(checked, "queueStatus"),
  statusLatencyMs: timings(checked),
}, null, 2));
