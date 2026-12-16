-- =============================================================
-- NexVenta Marketplace — Proveedores y plantillas de vale
-- Rollback de la migración 0003.
--
-- ADVERTENCIA: operación destructiva. Elimina todos los
-- proveedores, sus vales y las asignaciones de proveedor a
-- publicaciones. No toca las demás tablas ni Storage.
--
-- No ejecutar sin autorización explícita del dueño.
-- =============================================================

drop function if exists public.save_marketplace_supplier(uuid, text, text, text, text, text, jsonb);

drop table if exists public.marketplace_listing_suppliers;
drop table if exists public.marketplace_supplier_vouchers;
drop table if exists public.marketplace_suppliers;
