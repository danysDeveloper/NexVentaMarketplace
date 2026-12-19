-- =============================================================
-- NexVenta Marketplace — Estafadores privados
-- Rollback de la migración 0005.
--
-- ADVERTENCIA: operación destructiva. Elimina la tabla
-- marketplace_scammers y todos los registros de estafadores. No
-- toca las demás tablas ni Storage. Es irreversible y no hay
-- rollback automático de datos.
--
-- No ejecutar sin autorización explícita del dueño.
-- =============================================================

drop table if exists public.marketplace_scammers;
