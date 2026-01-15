-- MIGRACIÓN (Hostinger / phpMyAdmin)

ALTER TABLE journey_runs
  ADD COLUMN steps_last BIGINT NULL AFTER current_hito_id,
  ADD COLUMN stride_m DECIMAL(5,3) NOT NULL DEFAULT 0.750 AFTER steps_last;
