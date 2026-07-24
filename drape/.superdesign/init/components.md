# Shared components

## `src/components/owner-console.tsx`
Owner workspace: boutique bootstrap, AI catalogue ingestion, publishing and UPI submission.

```tsx
export function OwnerConsole() {
  // Google authentication, tenant bootstrap, catalogue and billing mutations.
  return <div className="console">{/* owner workspace */}</div>;
}
```

## `src/components/reel-storefront.tsx`
Customer vertical Reels storefront with virtual try-on sheet.

```tsx
export function ReelStorefront({ shop }: { shop: string }) {
  return <main className="store-shell">{/* vertically snapped dress reels */}</main>;
}
```
