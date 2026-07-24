# Extractable components

## OwnerWorkspaceShell
- Source: `src/components/owner-console.tsx`
- Category: layout
- Description: Tenant operator shell with account actions and work areas.
- Extractable props: `shopName`, `tenantId`, `accountState`
- Hardcoded: Drape wordmark and product navigation.

## DressIngestCard
- Source: `src/components/owner-console.tsx`
- Category: basic
- Description: Catalogue image ingestion card with AI status.
- Extractable props: `running`, `message`, `catalogueCount`
- Hardcoded: catalogue ingestion copy.

## ReelStorefront
- Source: `src/components/reel-storefront.tsx`
- Category: layout
- Description: Full-screen mobile-first vertical dress navigator.
- Extractable props: `shop`, `dresses`, `activeIndex`
- Hardcoded: like, share and try-on affordances.
