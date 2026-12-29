// little helpers so im not repeating this formatting stuff everywhere
const money = (v, digits = 2) =>
  Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits });

export const formatDollars = (v) => `${v < 0 ? "-" : ""}$${money(v)}`;
export const formatChange = (v) => `${v < 0 ? "-" : "+"}$${money(v)}`;
export const formatPercent = (v) => `${v < 0 ? "-" : "+"}${money(v)}%`;
export const formatWholeDollars = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
// cheap crypto can be a fraction of a cent, two decimals would just say $0.00
export const formatPrice = (v) => `$${money(v, v < 1 ? 6 : 2)}`;
export const formatShares = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 8 });
export const formatDay = (iso) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const signClass = (v) => (v < 0 ? "negative" : "positive");
