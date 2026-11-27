export function currencyToPaisa(value: unknown): bigint {
  if (typeof value !== "string" && typeof value !== "number") throw new Error("Enter an amount in rupees.");
  const text = String(value).trim();
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error("Amount must be positive and have at most two decimal places.");
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
}

export function paisaToRupees(value: bigint | string): string {
  const paisa = BigInt(value);
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;
  return `${negative ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}
