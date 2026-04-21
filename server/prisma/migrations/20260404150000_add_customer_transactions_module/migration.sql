CREATE TABLE "CustomerTransaction" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "customerAccountId" INTEGER NOT NULL,
  "type" TEXT NOT NULL,
  "amount" REAL NOT NULL,
  "note" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "CustomerTransaction_customerAccountId_fkey" FOREIGN KEY ("customerAccountId") REFERENCES "CustomerAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CustomerTransaction_customerAccountId_createdAt_idx" ON "CustomerTransaction"("customerAccountId", "createdAt");

INSERT INTO "CustomerTransaction" ("customerAccountId", "type", "amount", "note", "createdAt", "updatedAt")
SELECT
  "id",
  CASE
    WHEN lower(ifnull("balanceStatus", '')) = 'credit' THEN 'withdrawal'
    WHEN lower(ifnull("balanceStatus", '')) = 'debit' THEN 'deposit'
    ELSE 'deposit'
  END,
  abs(ifnull("balanceAmount", 0)),
  NULL,
  COALESCE("createdAt", CURRENT_TIMESTAMP),
  COALESCE("updatedAt", CURRENT_TIMESTAMP)
FROM "CustomerAccount"
WHERE ifnull("balanceAmount", 0) <> 0;
