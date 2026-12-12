import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildFeed,
  FeedError,
  safeEqual,
  type FeedCategoryRow,
  type FeedHomeBlockListingRow,
  type FeedHomeBlockRow,
  type FeedImageRow,
  type FeedListingRow,
  type FeedSettingsRow,
} from './feed.ts';

const BUCKET = 'marketplace-images';
const SIGNED_URL_TTL_SECONDS = 3600;

interface ListingWithImages extends FeedListingRow {
  readonly marketplace_images?: readonly FeedImageRow[];
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const ownerId = Deno.env.get('MARKETPLACE_OWNER_ID');
  const buildKey = Deno.env.get('MARKETPLACE_BUILD_KEY');

  if (!supabaseUrl || !serviceRoleKey || !ownerId || !buildKey) {
    return json({ error: 'server_misconfigured' }, 500);
  }

  const providedKey = request.headers.get('x-marketplace-build-key');
  if (!providedKey || !(await safeEqual(providedKey, buildKey))) {
    return json({ error: 'unauthorized' }, 401);
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const [
    settingsResult,
    categoriesResult,
    listingsResult,
    homeBlocksResult,
    homeBlockListingsResult,
  ] = await Promise.all([
    client
      .from('marketplace_settings')
      .select('store_name, whatsapp_number, hero_title, hero_subtitle, seo_title, seo_description')
      .eq('user_id', ownerId)
      .maybeSingle(),
    client
      .from('marketplace_categories')
      .select('id, name, slug, sort_order')
      .eq('user_id', ownerId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .limit(500),
    client
      .from('marketplace_listings')
      .select(
        'id, title, slug, reference_code, description, price_usd, category_id, status, ' +
          'published_at, updated_at, ' +
          'marketplace_images(listing_id, storage_path, alt_text, sort_order)',
      )
      .eq('user_id', ownerId)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(1000),
    client
      .from('marketplace_home_blocks')
      .select(
        'id, kind, sort_order, is_active, title, subtitle, brand, headline, ' +
          'description, affiliate_url, image_path, image_alt',
      )
      .eq('user_id', ownerId),
    client
      .from('marketplace_home_block_listings')
      .select('block_id, listing_id, sort_order')
      .eq('user_id', ownerId),
  ]);

  if (
    settingsResult.error ||
    categoriesResult.error ||
    listingsResult.error ||
    homeBlocksResult.error ||
    homeBlockListingsResult.error
  ) {
    console.error('marketplace-feed: query failed');
    return json({ error: 'feed_unavailable' }, 500);
  }

  const rows = (listingsResult.data ?? []) as unknown as readonly ListingWithImages[];
  const images = rows.flatMap((row) => row.marketplace_images ?? []);

  const signImage = async (path: string): Promise<string> => {
    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      throw new Error('No se pudo firmar la foto.');
    }
    return data.signedUrl;
  };

  try {
    const feed = await buildFeed({
      settings: (settingsResult.data ?? null) as unknown as FeedSettingsRow | null,
      categories: (categoriesResult.data ?? []) as unknown as readonly FeedCategoryRow[],
      listings: rows,
      images,
      homeBlocks: (homeBlocksResult.data ?? []) as unknown as readonly FeedHomeBlockRow[],
      homeBlockListings: (homeBlockListingsResult.data ??
        []) as unknown as readonly FeedHomeBlockListingRow[],
      signImage,
    });

    return json(feed);
  } catch (error) {
    if (error instanceof FeedError) {
      return json({ error: error.code }, error.status);
    }
    console.error('marketplace-feed: feed build failed');
    return json({ error: 'feed_unavailable' }, 500);
  }
});
