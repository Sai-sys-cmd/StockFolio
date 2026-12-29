const eastern = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/New_York" });
  return (date) => format.format(new Date(date));
};
// longer ranges come as plain dates with no time, they have to be read as utc or they slip back a day
const plain = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  return (date) => format.format(new Date(date));
};

const time = { hour: "numeric", minute: "2-digit" };
const hour = { hour: "numeric" };
const monthDay = { month: "short", day: "numeric" };
const monthYear = { month: "short", year: "numeric" };
const fullDate = { ...monthDay, year: "numeric" };

// tick is the short label under the chart, full is what shows when pointing at it
export const RANGES = {
  "1D": { phrase: "over the last trading day", tick: eastern(hour), full: eastern({ ...monthDay, ...time }) },
  "1W": { phrase: "for the past week", tick: eastern(monthDay), full: eastern({ ...monthDay, ...time }) },
  "1M": { phrase: "for the past month", tick: plain(monthDay), full: plain(fullDate) },
  "3M": { phrase: "for the past 3 months", tick: plain(monthDay), full: plain(fullDate) },
  "1Y": { phrase: "for the past year", tick: plain({ month: "short" }), full: plain(fullDate) },
  ALL: { phrase: "as far back as prices go", tick: plain({ year: "numeric" }), full: plain(monthYear) },
};

// one tick per label, otherwise a week of 30 minute points says "Dec 28" five times in a row.
// then skips some if they wouldnt all fit
export function pickTicks(points, format, room) {
  const firsts = [];
  points.forEach((p, i) => {
    const label = format(p.date);
    if (label !== firsts.at(-1)?.label) firsts.push({ i, label });
  });
  if (firsts.length > 1 && firsts[1].i / points.length < 0.05) firsts.shift(); // a sliver of a day at the start
  const every = Math.ceil(firsts.length / Math.max(room, 1));
  return firsts.filter((_, i) => i % every === 0);
}

// round numbers for the side of the chart, like 7000 and 7500 instead of 7132.4
export function niceTicks(low, high, count = 4) {
  const rough = (high - low) / count;
  if (!(rough > 0)) return [low];
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const ticks = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) ticks.push(v);
  return ticks;
}
