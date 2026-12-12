-- =============================================================
-- NexVenta Marketplace — Portada editorial
-- Rollback de la migración 0002.
--
-- ADVERTENCIA: elimina la configuración de secciones, banners y
-- productos de sección. Las imágenes de banner del bucket compartido
-- NO se borran aquí: quedan huérfanas bajo <user_id>/home-banners/ y
-- su limpieza requiere autorización explícita.
--
-- No ejecutar sin autorización explícita del dueño.
-- =============================================================

drop trigger if exists marketplace_home_blocks_touch_updated_at
  on public.marketplace_home_blocks;
drop trigger if exists marketplace_home_blocks_max
  on public.marketplace_home_blocks;
drop trigger if exists marketplace_home_block_listings_require_section
  on public.marketplace_home_block_listings;
drop trigger if exists marketplace_home_block_listings_touch_parent
  on public.marketplace_home_block_listings;

drop function if exists public.save_marketplace_home_section(uuid, text, text, boolean, uuid[]);
drop function if exists public.reorder_marketplace_home_blocks(uuid[]);
drop function if exists public.marketplace_home_blocks_max();
drop function if exists public.touch_marketplace_home_block_from_listing();
drop function if exists public.marketplace_home_block_listings_require_section();

drop table if exists public.marketplace_home_block_listings;
drop table if exists public.marketplace_home_blocks;
