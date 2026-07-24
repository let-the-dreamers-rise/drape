# Drape — XPRIZE product foundation

Drape is a multi-tenant AI storefront for independent fashion boutiques. It is not a demo dashboard: the public surface is a full-screen vertically swipable Reels storefront; owners run a separate tenant console; the platform admin console is restricted to `veddixit195@gmail.com`.

## Included

- Customer Reels flow at `/s/atelier-noor`: native vertical `scroll-snap`, so every downward swipe moves to the next dress.
- Separate product surfaces: `/s/[shop]`, `/app`, and `/admin`.
- Gemini catalogue-operation route at `POST /api/ai/catalogue`, producing structured product attributes plus a reel script.
- PayPal webhook boundary at `POST /api/webhooks/paypal`.
- Firebase security rules for tenant isolation, photo storage, UPI review, and AI audit logs.
- Firebase App Hosting configuration. App Hosting runs on Google Cloud through Cloud Build, Cloud Run, and Cloud CDN.

## Required production setup

1. Create a Firebase project on the Blaze plan; enable Google Authentication, Firestore, and Cloud Storage.
2. Add `.env.example` values to Firebase App Hosting. Keep `GEMINI_API_KEY` in Secret Manager, never in browser code.
3. Give the App Hosting service account Vertex AI access and call the GA `virtual-try-on-001` endpoint for private user-photo/dress previews.
4. Set up PayPal subscriptions and validate webhook signatures before granting entitlements.
5. Deploy through Firebase App Hosting.

## Evidence plan

Capture real deployed Gemini interactions, Firestore AI-run records, Vertex Try-On request logs, a real $10 payment, customer feedback, and actual expense/revenue evidence. Do not claim those before they exist.
