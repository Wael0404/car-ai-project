/**
 * One-off, after raising SIGNUP_CREDITS: accounts that received a smaller
 * welcome gift get the difference, once ("Cadeau de bienvenue" in their
 * history). Safe to run again: an account is topped up once per level.
 * Usage: npx tsx scripts/topup-signup-bonus.ts
 */
import { config } from "../src/config.js";
import { grantCredits } from "../src/lib/credits.js";
import { prisma } from "../src/lib/db.js";

const gifts = await prisma.creditEntry.groupBy({
  by: ["userId"],
  where: { reason: "signup_bonus" },
  _sum: { delta: true },
});

let topped = 0;
for (const g of gifts) {
  const missing = config.SIGNUP_CREDITS - (g._sum.delta ?? 0);
  if (missing <= 0) continue;
  if (await grantCredits(g.userId, missing, "signup_bonus", `${g.userId}|topup-${config.SIGNUP_CREDITS}`)) topped++;
}
console.log(`${gifts.length} accounts with a welcome gift, ${topped} topped up to ${config.SIGNUP_CREDITS} tokens.`);
await prisma.$disconnect();
process.exit(0);
