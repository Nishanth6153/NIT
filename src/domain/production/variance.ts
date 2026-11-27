import { Prisma } from "@prisma/client";

export function calculateVariance(plannedValue: string, actualValue: string, tolerancePercent = "3") {
  const planned = new Prisma.Decimal(plannedValue);
  const actual = new Prisma.Decimal(actualValue);
  const tolerance = new Prisma.Decimal(tolerancePercent);
  if (planned.lt(0) || actual.lt(0) || tolerance.lt(0)) throw new Error("Variance inputs cannot be negative");
  const percent = planned.isZero() ? new Prisma.Decimal(0) : actual.sub(planned).div(planned).mul(100);
  return { variancePercent: percent.toFixed(2), flagged: percent.abs().gt(tolerance) };
}
