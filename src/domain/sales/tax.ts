export function calculateTaxPaisa(taxablePaisa: bigint, ratePercent: string): bigint {
  if (taxablePaisa < 0n) throw new Error("Taxable amount cannot be negative");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(ratePercent.trim());
  if (!match) throw new Error("Tax rate must be a non-negative percentage with at most two decimal places");
  const rateBasisPoints = BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const numerator = taxablePaisa * rateBasisPoints;
  return (numerator + 5000n) / 10000n;
}

export function splitTaxPaisa(taxPaisa: bigint, intrastate: boolean) {
  if (taxPaisa < 0n) throw new Error("Tax cannot be negative");
  if (!intrastate) return { cgstPaisa: 0n, sgstPaisa: 0n, igstPaisa: taxPaisa };
  const cgstPaisa = taxPaisa / 2n;
  return { cgstPaisa, sgstPaisa: taxPaisa - cgstPaisa, igstPaisa: 0n };
}

export function financialYearAt(date: Date, timeZone = "Asia/Kolkata"): string {
  const parts = new Intl.DateTimeFormat("en-IN", { timeZone, month: "numeric", year: "numeric" }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
