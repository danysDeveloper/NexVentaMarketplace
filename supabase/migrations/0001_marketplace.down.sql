-- =============================================================
-- NexVenta Marketplace independiente
-- Rollback de la migración base.
--
-- ADVERTENCIA: borra el bucket y todos los objetos de Storage del
-- marketplace. Es irreversible. No ejecutar sin autorización explícita.
-- =============================================================

-- -------------------------------------------------------------
-- 1. Storage
-- -------------------------------------------------------------
drop policy if exists marketplace_storage_images_own on storage.objects;

delete from storage.objects
where bucket_id = 'marketplace-images';

delete from storage.buckets
where id = 'marketplace-images';

-- -------------------------------------------------------------
-- 2. Triggers
-- -------------------------------------------------------------
drop trigger if exists marketplace_categories_touch_updated_at
  on public.marketplace_categories;
drop trigger if exists marketplace_listings_touch_updated_at
  on public.marketplace_listings;
drop trigger if exists marketplace_settings_touch_updated_at
  on public.marketplace_settings;
drop trigger if exists marketplace_categories_freeze_slug
  on public.marketplace_categories;
drop trigger if exists marketplace_listings_freeze_identity
  on public.marketplace_listings;
drop trigger if exists marketplace_listings_validate_publish
  on public.marketplace_listings;
drop trigger if exists marketplace_images_max_five
  on public.marketplace_images;
drop trigger if exists marketplace_settings_whatsapp_required
  on public.marketplace_settings;

-- -------------------------------------------------------------
-- 3. Funciones
-- -------------------------------------------------------------
drop function if exists public.reorder_marketplace_images(uuid, uuid[]);
drop function if exists public.reorder_marketplace_categories(uuid[]);
drop function if exists public.next_marketplace_reference_code();
drop function if exists public.marketplace_settings_whatsapp_required();
drop function if exists public.marketplace_images_max_five();
drop function if exists public.marketplace_listings_validate_publish();
drop function if exists public.marketplace_listings_freeze_identity();
drop function if exists public.marketplace_categories_freeze_slug();
drop function if exists public.touch_updated_at();

-- -------------------------------------------------------------
-- 4. Tablas
-- -------------------------------------------------------------
drop table if exists public.marketplace_images;
drop table if exists public.marketplace_listings;
drop table if exists public.marketplace_categories;
drop table if exists public.marketplace_settings;

-- -------------------------------------------------------------
-- 5. Secuencia
-- -------------------------------------------------------------
drop sequence if exists public.marketplace_reference_seq;
