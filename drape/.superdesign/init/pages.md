# Key page dependency trees

## `/app` owner workspace
Entry: `src/app/app/page.tsx`
- `src/components/owner-console.tsx`
  - `src/lib/firebase-client.ts`
  - `lucide-react`
- `src/app/globals.css`

## `/s/[shop]` storefront
Entry: `src/app/s/[shop]/page.tsx`
- `src/components/reel-storefront.tsx`
  - `src/lib/firebase-client.ts`
- `src/app/globals.css`

## `/admin` platform control
Entry: `src/app/admin/page.tsx`
- `src/components/admin-console.tsx`
  - `src/lib/firebase-client.ts`
- `src/app/globals.css`
