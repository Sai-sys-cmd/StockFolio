// works out when the us stock market is open. the holidays follow fixed rules, so this calculates
// them for any year instead of needing a new hardcoded list every january

const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;
const EARLY_CLOSE = 13 * 60;

const day = (year, month, date) => new Date(Date.UTC(year, month - 1, date));
const addDays = (d, n) => new Date(d.getTime() + n * 86_400_000);
const toKey = (d) => d.toISOString().slice(0, 10);

// like "3rd monday of january", weekday 0 is sunday
function nthWeekday(year, month, weekday, n) {
  const first = day(year, month, 1);
  return addDays(first, ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7);
}

function lastMonday(year, month) {
  const last = day(year, month + 1, 0);
  return addDays(last, -((last.getUTCDay() + 6) % 7));
}

// saturday holidays move to friday, sunday ones move to monday
function observed(d) {
  if (d.getUTCDay() === 6) return addDays(d, -1);
  if (d.getUTCDay() === 0) return addDays(d, 1);
  return d;
}

// the standard gregorian easter formula, only needed because good friday is a market holiday
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return day(year, Math.floor(n / 31), (n % 31) + 1);
}

export function getHolidays(year) {
  const newYears = day(year, 1, 1);
  return [
    // the one exception, if new years is a saturday the market just doesnt take a day off for it
    ...(newYears.getUTCDay() === 6 ? [] : [observed(newYears)]),
    nthWeekday(year, 1, 1, 3), // mlk day
    nthWeekday(year, 2, 1, 3), // presidents day
    addDays(easter(year), -2), // good friday
    lastMonday(year, 5), // memorial day
    observed(day(year, 6, 19)), // juneteenth
    observed(day(year, 7, 4)),
    nthWeekday(year, 9, 1, 1), // labor day
    nthWeekday(year, 11, 4, 4), // thanksgiving
    observed(day(year, 12, 25)),
  ].map(toKey);
}

const isTradingDay = (d) =>
  d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !getHolidays(d.getUTCFullYear()).includes(toKey(d));

// july 3rd, christmas eve and the day after thanksgiving all end at 1pm
function closingTime(d) {
  const year = d.getUTCFullYear();
  const early = [day(year, 7, 3), day(year, 12, 24), addDays(nthWeekday(year, 11, 4, 4), 1)].map(toKey);
  return early.includes(toKey(d)) ? EARLY_CLOSE : CLOSE;
}

// the date and time on the clock in new york, no matter where the browser is
function getEasternTime(now) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
      hourCycle: "h23", // hour12: false calls midnight "24" in some browsers, which threw off the next open date
    }).formatToParts(now).map((p) => [p.type, Number(p.value)])
  );
  return { today: day(parts.year, parts.month, parts.day), minutes: parts.hour * 60 + parts.minute };
}

export function getMarketStatus(now = new Date()) {
  const { today, minutes } = getEasternTime(now);
  if (isTradingDay(today) && minutes >= OPEN && minutes < closingTime(today)) {
    return { isOpen: true, nextOpen: null };
  }

  let next = isTradingDay(today) && minutes < OPEN ? today : addDays(today, 1);
  while (!isTradingDay(next)) next = addDays(next, 1);
  const label = next.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
  });
  return { isOpen: false, nextOpen: `${label} at 9:30 AM ET` };
}
