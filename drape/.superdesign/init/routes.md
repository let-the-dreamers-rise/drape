# Routes

- `/` — landing page, `src/app/page.tsx`
- `/app` — authenticated boutique workspace, `src/app/app/page.tsx` → `OwnerConsole`
- `/admin` — platform admin, `src/app/admin/page.tsx` → `AdminConsole`
- `/s/[shop]` — public vertical dress Reels, `src/app/s/[shop]/page.tsx` → `ReelStorefront`

API routes are under `src/app/api` for authentication bootstrap, tenant catalogue, virtual try-on, billing, UPI approval, and PayPal webhooks.
