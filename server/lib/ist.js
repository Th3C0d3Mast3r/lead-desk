const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// The calendar day in India (IST) that contains `date`. Does not depend on the server's time zone.
export function istDay(date) {
  const ymd = new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  return {
    ymd,
    start: new Date(`${ymd}T00:00:00+05:30`),
    end: new Date(`${ymd}T23:59:59.999+05:30`),
  };
}
