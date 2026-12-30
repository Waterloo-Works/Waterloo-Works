BEGIN;
ALTER TABLE public."Job"
  ADD COLUMN "cashMin" numeric(9,2),
  ADD COLUMN "cashMax" numeric(9,2),
  ADD COLUMN "cashCurrency" text,
  ADD COLUMN "cashPeriod" text,
  ADD COLUMN "equityOffered" boolean NOT NULL DEFAULT false,
  ADD COLUMN "equityMinPct" numeric(7,4),
  ADD COLUMN "equityMaxPct" numeric(7,4);

-- A check passes on NULL, so each rule names the columns that must be present.
ALTER TABLE public."Job" ADD CONSTRAINT "Job_cash_check" CHECK (
  ("cashMin" IS NULL AND "cashMax" IS NULL AND "cashCurrency" IS NULL AND "cashPeriod" IS NULL)
  OR (
    ("cashMin" IS NOT NULL OR "cashMax" IS NOT NULL)
    AND "cashCurrency" IS NOT NULL AND "cashCurrency" IN ('CAD', 'USD')
    AND "cashPeriod" IS NOT NULL AND "cashPeriod" IN ('HOUR', 'YEAR')
    AND ("cashMin" IS NULL OR "cashMin" > 0)
    AND ("cashMax" IS NULL OR "cashMax" > 0)
    AND ("cashMin" IS NULL OR "cashMax" IS NULL OR "cashMin" <= "cashMax")
  )
);
ALTER TABLE public."Job" ADD CONSTRAINT "Job_equity_check" CHECK (
  ("equityOffered" OR ("equityMinPct" IS NULL AND "equityMaxPct" IS NULL))
  AND ("equityMinPct" IS NULL OR ("equityMinPct" > 0 AND "equityMinPct" <= 100))
  AND ("equityMaxPct" IS NULL OR ("equityMaxPct" > 0 AND "equityMaxPct" <= 100))
  AND ("equityMinPct" IS NULL OR "equityMaxPct" IS NULL OR "equityMinPct" <= "equityMaxPct")
);
COMMIT;
