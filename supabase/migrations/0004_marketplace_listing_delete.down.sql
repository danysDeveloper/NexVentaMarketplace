-- =============================================================
-- NexVenta Marketplace — Eliminar publicaciones
-- Rollback de la migración 0004.
--
-- ADVERTENCIA: revoca DELETE sobre marketplace_listings a
-- authenticated y elimina el trigger y la función de aviso. No
-- restaura los productos eliminados ni sus imágenes. No restaura los
-- privilegios por defecto de service_role: quedan en SELECT, que es
-- lo que necesita el feed. No toca las demás tablas ni Storage.
--
-- No ejecutar sin autorización explícita del dueño.
-- =============================================================

drop trigger if exists marketplace_listings_touch_settings_on_delete
  on public.marketplace_listings;
drop function if exists public.marketplace_listings_touch_settings_on_delete();
revoke delete on public.marketplace_listings from authenticated;
