// little helpers so im not repeating this formatting stuff everywhere
const number = (v, digits = 2) =>
  Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits });

const MINUS = "\u2212"; // a real minus sign, it lines up with the plus. a hyphen is too short
const sign = (v) => (v < 0 ? MINUS : "+");

export const formatDollars = (v) => `${v < 0 ? MINUS : ""}$${number(v)}`;
export const formatChange = (v) => `${sign(v)}$${number(v)}`;
export const formatPercent = (v) => `${sign(v)}${number(v)}%`;
// no plus or minus, for sentences that already say up or down
export const plainDollars = (v) => `$${number(v)}`;
export const plainPercent = (v) => `${number(v)}%`;
export const formatShare = (v) => `${v > 0 && v < 1 ? "<1" : Math.round(v)}%`;
export const formatWholeDollars = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
// cheap crypto can be a fraction of a cent, two decimals would just say $0.00
export const formatPrice = (v) => `$${number(v, v < 1 ? 6 : 2)}`;
export const formatShares = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 8 });
export const formatVolume = (v) => v.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const formatDay = (iso) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const plural = (n, word) => `${formatShares(n)} ${word}${n === 1 ? "" : "s"}`;
export const signClass = (v) => (v < 0 ? "loss" : "gain");
