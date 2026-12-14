# LOUVRE SINGA — Fine-Art Gallery & Collector Platform

LOUVRE SINGA is a digital fine-art gallery and collector community where artists publish original works with transparent acquisition modes, collectors purchase artwork through administrator-reviewed purchase requests, and art enthusiasts engage with studio dispatches.

## User Roles

LOUVRE SINGA implements a **role-based access control system** with three user types:

| Role | Can Browse | Can Purchase | Can Upload Artwork | Can Create Posts | Has Collection |
|------|------------|--------------|------------------|-----------------|----------------|
| **Art Lover** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Collector** | ✅ | ✅ | ❌ | ❌ | ✅ |
| **Artist** | ✅ | ❌ | ✅ | ✅ | ❌ |

**Note:** The current application requires a signed-in Collector to open the artwork catalogue, artist directory, and artwork detail routes. These pages are not included in the public SEO sitemap and must not be made indexable by weakening their existing access controls.

## Features Implemented

- **Discover / Exhibition Salon (`/`)**: Editorial hero, featured studio works, thematic collector capsules, featured artist roster, and community journal dispatches.
- **Artwork Gallery (`/gallery`)**: Responsive catalogue with search by title, medium, or artist; category filters (`Painting`, `Photography`, `Sculpture`, `Drawing`, `Digital Art`); Saved shortlist filter; and sorting by newest, price, or popularity.
- **Artwork Details (`/artwork/:id`)**: High-resolution framing & surface inspection views, lightbox plate viewer, museum accession metadata (`dl`), and artist-selectable sales modes:
  1. `Buy Now` (opens an administrator-mediated purchase request for available direct-sale works; requests do not collect payment or mark artwork sold)
  2. `Private Negotiation` (offered by private negotiation; enquiries are handled directly by the gallery)
- **Artists Directory & Studio Profiles (`/artists`, `/artists/:id`)**: Atelier cover photography, artist biographies, portfolio grids, and follow controls.
- **Community Journal (`/community`)**: Post composer with optional catalogue artwork reference, appreciation likes, expandable comments, share links, and atelier follow controls.
- **Built-in image cropping**: Selecting an image on the device opens the in-app crop editor (`src/components/ui/ImageCropDialog.tsx`) before upload — for artwork plates, community post images, profile pictures (artists and collectors), and class thumbnails. Users pan, zoom, and rotate (90° steps), pick an output format (Original, Square, Portrait, Landscape), preview the result, or keep the untouched original file. Output is encoded from the source pixels at the crop's native resolution, so signatures, edges, and details are not cut off unless the artist chooses to crop them.
- **Online Classes (`/online-classes`)**: Class catalogue powered by the `public.online_classes` table and the `online-class-thumbnails` bucket.
  - Artists manage their own classes from the **My Classes** section of the artist dashboard: create, edit, delete, publish, and unpublish. Publishing is immediate — no admin approval queue. Artists remain owners of their classes (`created_by`).
  - Admins keep full control in `/admin` → Online Classes: view every class with its owner, edit, delete, publish, or unpublish, and monitor totals, published/unpublished counts, and active (live/scheduled) classes.
  - Published classes are publicly viewable by signed-in members and anonymous visitors; enrollment and watching still benefit from a signed-in account (RLS: only `published = true` rows are public; artists see their own drafts; admins see everything).
- **Artist profile background**: An artist's atelier cover banner (`/artists/:id`) and dashboard backdrop use the artist's dedicated cover image when set, and fall back to the artist's profile picture (`profiles.avatar_url`) so an uploaded profile photo automatically becomes their profile background.
- **Private conversations removed**: The private artist ↔ collector messaging / offer negotiation feature (`/messages`, `conversations`, `messages`, `artwork_offers`, and purchase intents) has been retired. Its database tables are kept as legacy records with all client-facing grants revoked (see `supabase/migrations/20261120000000_remove_private_conversations.sql`); collector acquisition now flows exclusively through the administrator-reviewed purchase request workflow.

- **Purchase requests**: Visitors can submit buyer contact and delivery details for available direct-sale artwork. Requests are stored separately from artist-visible orders and can only be accessed or status-managed through administrator-protected server routes.
- **Collector Collection Gallery (`/collection`)**:
  - **Collectors only**: View all purchased artworks in a personal gallery
  - Tracks total amount spent on acquisitions
  - Shows purchased artwork with all details
  - Responsive grid layout matching the main gallery style
- **Role-based Dashboards (`/dashboard/artist`, `/dashboard/collector`, `/dashboard/art-lover`, `/admin`)**: Sign-in is routed to the dashboard matching the role stored in `public.profiles`. `/dashboard` resolves to the current user's role-specific dashboard; artists manage listings at `/add-artwork`.
- **Authentication (`/login`, `/signup`, `/verify-email`)**: Supabase Auth manages email/password accounts for `Admin`, `Artist`, `Collector`, and `Art Lover`. Public registration is limited to Artist, Collector, and Art Lover. New accounts must confirm their email before profile synchronization or protected dashboard/API access; confirmation links return through `/auth/callback`. Passwords are never stored in application tables; first/last name and phone details are stored separately from the public profile.
  - **Role selection**: Users choose their role during signup (Artist, Collector, or Art Lover)
  - **Role switching**: Users can create multiple accounts with different roles
- **Page transitions**: Route changes use lightweight Motion transitions and respect the user's reduced-motion preference.
- **Helpline**: The footer links to the Louvre Singa TikTok profile and restored WhatsApp and Instagram destinations by default. Environment overrides must use HTTPS and the corresponding platform domain.
- **Artist artwork uploads**: Uploaded JPEG, PNG, and WebP images are stored in the public `artwork-images` Supabase Storage bucket. Artwork records store the resulting public Supabase URL, so the image is available across browsers and to all visitors.
- **Role-based access**: Users can sign up as **Artist**, **Collector**, or **Art Lover**. Each role has specific permissions for browsing, purchasing, uploading, and collecting artwork.

## Architecture & Database Setup

- **Supabase is the single persistent backend**: Supabase Postgres stores profiles, private account details, artwork, community activity, saved collections, and administrator-reviewed purchase requests. The Express API uses the caller's verified Supabase access token for ordinary operations and the server-only Supabase secret for trusted operations.
- **Vercel deployment**: `api/[...path].ts` exposes the Express API as a Vercel Function; the API rewrite in `vercel.json` routes `/api/*` to that function. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel for the browser build, and `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or the matching `VITE_` variables) for the API function. Both sets must point to the same Supabase project; Vite embeds its variables at build time, while the API reads its variables at function runtime. The ignored local `.env` file is not deployed. `SUPABASE_SECRET_KEY` is also required at runtime for profile synchronization and must remain server-only. Redeploy after changing environment variables.
- **Authentication**: Supabase Auth is the only account/session provider. Email/password registration and sign-in use the existing Supabase Auth flow; explore remains available without signing in. Public signup accepts Artist, Collector, or Art Lover. The user's role is read from their `public.profiles` row; profile roles cannot be changed through authenticated profile updates.
- **Artwork storage**: Images go to the existing public `artwork-images` bucket. Uploads are restricted to authenticated artist accounts and a folder named for their Auth user ID; MIME types are JPEG, PNG, WebP, or GIF, up to 10 MB. Artwork metadata references the public Storage URL.
- **Live classes**: Apply `supabase/migrations/20261212000000_live_streaming.sql` and configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` for the server. These LiveKit credentials must remain server-only. Browser playback and audience reactions also require the Supabase browser variables above.
- **Administrator dashboard**: `/admin` and `/api/admin/*` require an authenticated account whose `public.profiles.role` is `admin`. User lists and analytics are loaded from persistent Supabase profile and content tables through the server API. The API verifies the role from Supabase using the caller's access token before querying administrator data. Administrator roles must be assigned through a trusted database operation. Configure `SUPABASE_SECRET_KEY` only in the trusted server/deployment environment. Never prefix it with `VITE_`.
- **Transactions**: A purchase request or intent is not a payment. Louvre Singa's intended split is 20% platform / 80% artist, with artist payout only after delivery confirmation, but no payment collection, escrow, delivery verification, or payout integration exists. The admin coordinates requests manually; a request does not reserve or mark artwork as sold. No legal compliance or settlement is asserted.
- **Schema**: Existing tables and policies in `supabase/migrations/` remain the foundation. The new security migration adds only missing demo fields and tightens profile, artwork, order, and Storage authorization. The old `public.users` mirror table is no longer used; if present from an earlier migration, it is retained rather than dropped to avoid data loss.

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and populate the required placeholders (never commit real secrets):

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (required by the browser; use only the Supabase publishable/anon key)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` (server equivalents; may be omitted when the `VITE_` equivalents are present)
- `SUPABASE_SECRET_KEY` (required for trusted profile synchronization and admin queries; server only; a legacy `SUPABASE_SERVICE_ROLE_KEY` is also accepted)
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (required for live broadcasts; server only)
- `VITE_HELPLINE_WHATSAPP_URL`, `VITE_HELPLINE_TIKTOK_URL`, `VITE_HELPLINE_INSTAGRAM_URL` (optional HTTPS overrides for the footer icons; the earlier social destinations are used as defaults)

`GEMINI_API_KEY` and `APP_URL` remain available for the existing AI/hosting integrations. No separately hosted PostgreSQL instance or database login credentials are required.

For Vercel, add the required variables under **Project Settings → Environment Variables** for each deployment environment, then trigger a new deployment. The browser variables must be present at build time; the API variables must be available to the function at runtime.

## SEO and Search Engine Setup

- The preferred origin is `https://louvresinga.com`. The Vercel configuration redirects `www.louvresinga.com` to the canonical host once deployed; Vercel already redirects HTTP requests to HTTPS.
- `npm run build` prerenders crawlable HTML for `/`, `/about`, `/exhibitions`, and `/community`, with route-specific titles, descriptions, canonicals, Open Graph/Twitter cards, and breadcrumbs. Organization and WebSite JSON-LD are included without unverified addresses, contact details, reviews, or social accounts.
- The build generates `/robots.txt` and `/sitemap.xml` and copies them into the production output. The Vercel rewrites serve them at those public paths. The sitemap contains only the four public routes listed above. Dynamic artwork, artist, online class, account, and admin routes are not prerendered, so they are excluded from the sitemap; class content is publicly viewable but is not listed for search engines. Do not loosen Supabase RLS to expand the sitemap.
- After deployment, protected routes and API responses receive `X-Robots-Tag: noindex, nofollow`; the React metadata manager also marks non-public routes `noindex`.
- Register a **Domain property** for `louvresinga.com` in Google Search Console and Bing Webmaster Tools. Verify ownership by adding the exact DNS TXT record each service provides at the domain's DNS host. Do not add a guessed verification token or claim verification until the service confirms it.
- After the SEO deployment is live, submit `https://louvresinga.com/sitemap.xml` in both webmaster tools. Use URL Inspection to test the homepage and About and Exhibitions pages. Search Console verification, sitemap submission, and indexing have not been performed by this repository.

### Supabase Auth Setup

1. Enable email/password authentication and **require email confirmation** in the Supabase dashboard. Signup intentionally refuses to establish an application session if Supabase returns an immediate session, which indicates email confirmation is disabled.
2. Set the Supabase Auth site URL and add each app origin to its allowed redirect URLs, including `http://localhost:3000/auth/callback` for local development and the corresponding `/auth/callback` URL for each deployed origin.
3. Assign `role = 'admin'` to the existing administrator's profile only through a trusted database operation. Public registration and profile synchronization cannot create or promote an administrator.
4. Link the Supabase CLI to project `majessboafhzsbardtmb` and review/apply pending migrations with `npx supabase db push`. Do not re-run the full `supabase/schema.sql` snapshot against an existing project.
5. Configure Helpline URL variables only with your official WhatsApp, TikTok, and Instagram destinations. Invalid URLs are omitted; unset URLs use the restored defaults.

The app's profile sync and admin routes require a server-only Supabase secret key. Missing credentials prevent those routes from succeeding; local build/tests do not verify a live Supabase project.

### 3. Run in Development

```bash
npm run dev
```

Starts the full-stack Express + Vite server at `http://localhost:3000`.

### 4. Type-Check & Build for Production

```bash
npm run lint
npm run build
```
