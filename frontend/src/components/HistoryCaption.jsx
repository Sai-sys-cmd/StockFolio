import { plainDollars, plainPercent } from "../format.js";
import { RANGES } from "../ranges.js";

// anything that would show as 0.00% is just flat
const describe = (percent, text) => (Math.abs(percent) < 0.005 ? "flat" : `${percent < 0 ? "down" : "up"} ${text}`);

// says what the chart shows in words, for anyone who cant or doesnt want to read a chart
export default function HistoryCaption({ points, range, subject, compare }) {
  const first = points[0];
  const last = points.at(-1);
  const change = last.value - first.value;
  const percent = (last.value / first.value - 1) * 100;
  const index = last.benchmark == null ? null : (last.benchmark / first.benchmark - 1) * 100;
  return (
    <p className="caption">
      {subject} {RANGES[range].phrase}: {describe(percent, `${plainDollars(change)} (${plainPercent(percent)})`)}.
      {compare && (index == null
        ? " The S&P 500 doesn't go back that far."
        : ` The S&P 500 over the same time: ${describe(index, plainPercent(index))}.`)}
    </p>
  );
}
