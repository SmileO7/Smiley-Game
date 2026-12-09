// Zahlen lesbar machen: 1500 -> 1.50K

export function formatNumber(num: number): string {
  if (typeof num !== "number" || isNaN(num)) return "0";
  if (num < 1000) return Math.floor(num).toString();
  const suffixes = [
    "K",
    "M",
    "B",
    "T",
    "Qa",
    "Qi",
    "Sx",
    "Sp",
    "Oc",
    "No",
    "De",
  ];
  let i = 0;
  while (num >= 1000 && i < suffixes.length) {
    num /= 1000;
    i++;
  }
  return num.toFixed(2) + (i > 0 ? suffixes[i - 1] : "");
}

/** Dauer grob und gut lesbar: "ca. 5 Min", "ca. 3 Std", "ca. 4 Tage". */
export function formatDuration(seconds: number): string {
  if (!isFinite(seconds)) return "–";
  if (seconds < 60) return "unter 1 Min";
  if (seconds < 3600) return `ca. ${Math.round(seconds / 60)} Min`;
  if (seconds < 86400) return `ca. ${Math.round(seconds / 3600)} Std`;
  if (seconds < 86400 * 365) return `ca. ${Math.round(seconds / 86400)} Tage`;
  return "über 1 Jahr";
}
