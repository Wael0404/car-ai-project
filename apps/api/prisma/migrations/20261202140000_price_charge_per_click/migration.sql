-- Prices are now paid on every "Voir les prix" click (CreditEntry), not unlocked once.
-- DropForeignKey
ALTER TABLE "PriceUnlock" DROP CONSTRAINT "PriceUnlock_userId_fkey";

-- DropTable
DROP TABLE "PriceUnlock";
