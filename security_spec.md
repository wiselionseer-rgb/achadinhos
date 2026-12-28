# Security Specification — Clube de Achadinhos (Firestore Rules TDD)

## 1. Data Invariants
1. **Admin-Only Catalog Management**: Only the verified bootstrap administrator (`lucasdanieltrader@gmail.com` with `email_verified == true`) or a registered document in `/admins/{uid}` can create, update, or delete `/products/{productId}` documents.
2. **Public Active Catalog Visibility**: Public storefront visitors can read and list `/products/{productId}` ONLY when `resource.data.active == true`. Inactive/archived products are readable only by admins.
3. **Strict Product Schema & Immutability**: Every product write must pass `isValidProduct(incoming())`, enforcing valid `productNumber` (1..999999), HTTPS `affiliateUrl`, allowed `category`/`platform`/`storeBadge`, bounded strings/arrays (`gallery.size() <= 6`), `createdBy == request.auth.uid`, and immutable `createdBy`/`createdAt` on update.
4. **Append-Only Analytics (`click_events`)**: Any storefront visitor may append a strictly validated `ClickEvent` (`create` only, with `createdAt == request.time`, valid `eventType`, valid `platform`, valid `category`, valid `productId`). Visitors CANNOT read, list, update, or delete `click_events`. Only verified admins can read, list, or delete `click_events`.
5. **PII & Admin Registry Isolation**: `/admins/{adminUid}` contains admin emails and is readable only by the matching admin user or bootstrap admin; writes are restricted exclusively to the verified bootstrap admin.
6. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on update MUST equal `request.time`.
7. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates document IDs via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Product Create**: Anonymous visitor tries `setDoc(doc(db, 'products', 'hack-1'), validProduct)` → DENIED.
2. **Non-Admin Authenticated Product Create**: Logged-in user `random@gmail.com` tries creating a product → DENIED.
3. **Email Spoofing Attack**: Token claims `email == 'lucasdanieltrader@gmail.com'` with `email_verified == false` → DENIED.
4. **Shadow Field Injection on Product**: Admin submits a valid product with extra field `{ isSuperAdmin: true }` → DENIED (`hasOnly` check).
5. **Immutable Field Tampering**: Admin tries to alter `createdBy` or `createdAt` during product update → DENIED.
6. **Client-Forged Timestamp**: Admin submits `createdAt: new Date(0)` instead of `serverTimestamp()` → DENIED.
7. **XSS / Unsafe Affiliate URL**: Admin submits `affiliateUrl: "javascript:alert(1)"` → DENIED (`^https://` regex).
8. **Gallery Array Overflow / DoW**: Admin submits `gallery` with 7 items (max 6) → DENIED.
9. **Path ID Poisoning**: Attacker attempts create on `/click_events/${"a".repeat(200)}` or ID with spaces/symbols → DENIED.
10. **Click Event Read Scraping**: Anonymous or regular authenticated user tries `getDocs(collection(db, 'click_events'))` → DENIED.
11. **Click Event Tampering / Update**: Visitor tries `updateDoc(doc(db, 'click_events', 'evt-1'), { eventType: 'buy_click' })` → DENIED.
12. **Self-Assigned Admin Escalation**: Non-admin user tries `setDoc(doc(db, 'admins', uid), { email: 'attacker@gmail.com', role: 'admin', createdAt: serverTimestamp() })` → DENIED.
