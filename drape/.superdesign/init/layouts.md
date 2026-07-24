# Layouts

## `src/app/layout.tsx`

```tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><PwaRegister />{children}</body></html>;
}
```

The owner console currently uses a desktop sidebar and responsive single-column mobile layout.
