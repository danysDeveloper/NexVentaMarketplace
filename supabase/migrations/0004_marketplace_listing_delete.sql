-- =============================================================
-- NexVenta Marketplace — Eliminar publicaciones
-- Migración 0004: DELETE permitido al dueño y aviso de cambios
-- Proyecto Supabase: lxiomidrlsyrsybwbjaq
--
-- Aditiva e idempotente: no modifica políticas RLS, tablas ni
-- Storage. Concede DELETE a authenticated sobre marketplace_listings;
-- la política marketplace_listings_own ya limita a las filas del
-- dueño. Deja a service_role en solo lectura (el feed solo necesita
-- SELECT y no debe poder borrar con la clave de servicio). Un trigger
-- AFTER DELETE actualiza updated_at de los ajustes del dueño para
-- marcar cambios pendientes. Las FKs en cascada de 0001–0003 eliminan
-- imágenes, asignaciones y vínculos con secciones.
-- No aplicar sin autorización explícita del dueño.
-- =============================================================

grant delete on public.marketplace_listings to authenticated;

-- service_role bypassa RLS: se revocan sus privilegios por defecto y
-- se conserva solo SELECT, que es lo que usa el feed.
revoke all on public.marketplace_listings from service_role;
grant select on public.marketplace_listings to service_role;

create or replace function public.marketplace_listings_touch_settings_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.marketplace_settings
  set updated_at = now()
  where user_id = old.user_id;

  return null;
end;
$$;

drop trigger if exists marketplace_listings_touch_settings_on_delete
  on public.marketplace_listings;
create trigger marketplace_listings_touch_settings_on_delete
  after delete on public.marketplace_listings
  for each row execute function public.marketplace_listings_touch_settings_on_delete();
