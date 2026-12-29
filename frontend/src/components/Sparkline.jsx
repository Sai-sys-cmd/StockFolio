export default function Sparkline({ values }) {
  if (!values || values.length < 2) return null;
  const low = Math.min(...values);
  const spread = Math.max(...values) - low || 1;
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * 96).toFixed(1)} ${(26 - ((v - low) / spread) * 24).toFixed(1)}`)
    .join("");
  return (
    <svg className={values.at(-1) < values[0] ? "sparkline loss" : "sparkline gain"} viewBox="0 0 96 28" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
