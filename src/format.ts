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
