/**
 * One-off, when tokens are switched on: owners keep, for free, the part
 * prices they could already see before (prices already found for their
 * cars). Only prices searched after this need a token.
 * Safe to run again (existing unlocks are skipped).
 * Usage: npx tsx scripts/grandfather-price-unlocks.ts
 */
import type { VehicleProfile } from "../src/agent/schema.js";
import { prisma } from "../src/lib/db.js";
import { maintenanceKey } from "../src/maintenanceJobs.js";

const cars = await prisma.vehicle.findMany({ select: { userId: true, spec: { select: { data: true } } } });

const unlocks = new Map<string, { userId: string; key: string }>();
for (const car of cars) {
  const profile = car.spec.data as unknown as VehicleProfile | null;
  const planKey = profile ? maintenanceKey(profile) : null;
  if (!planKey) continue;
  const prices = await prisma.partPrices.findMany({
    where: { key: { startsWith: `${planKey}|` }, status: "READY" },
    select: { key: true },
  });
  for (const p of prices) unlocks.set(`${car.userId}|${p.key}`, { userId: car.userId, key: p.key });
}

const { count } = await prisma.priceUnlock.createMany({ data: [...unlocks.values()], skipDuplicates: true });
console.log(`${cars.length} cars, ${unlocks.size} price lists already found, ${count} new free unlocks.`);
await prisma.$disconnect();
process.exit(0); // the job queues imported above keep a Redis connection open
