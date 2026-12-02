# TaniHitung Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: All paths not explicitly permitted are denied (`allow read, write: if false`).
2. **PII Isolation**: User profile documents (`/users/{userId}`) containing `email` and `full_name` can only be read, created, or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
3. **Tenant Ownership & Master Gate**: Every `farm_cycles`, `cost_items`, and `actual_expenses` document lives under `/users/{userId}/...`, enforces `user_id == request.auth.uid`, and subcollections verify parent `/users/{userId}/farm_cycles/{cycleId}` existence (`exists(...)`) and ownership via `get(...)`.
4. **Strict Keys & Anti-Shadow Fields**: Every `create` enforces `hasAll` + `hasOnly`, and every `update` enforces `affectedKeys().hasOnly(...)` paired with the full validation helper `isValid[Entity]()`.
5. **Immutable Ownership & Temporal Integrity**: `uid`, `user_id`, `id`, `cycle_id`, and `created_at` are immutable on update; `created_at` and `updated_at` must equal `request.time` (server timestamp).
6. **Path Variable Hardening**: Single-document operations validate `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on path IDs.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** to `/users/uid1/farm_cycles/cycle-1` (`request.auth == null`).
2. **Unverified email write** (`request.auth.token.email_verified == false`) to `/users/uid1`.
3. **Cross-tenant read (PII leak)**: User `uid2` reading `/users/uid1`.
4. **Cross-tenant list scraping**: User `uid2` listing `/users/uid1/farm_cycles`.
5. **Identity spoofing on create**: User `uid1` creating `/users/uid1/farm_cycles/cycle-1` with `user_id: "uid2"`.
6. **Shadow / Ghost field injection**: User `uid1` creating `/users/uid1` with extra key `plan_tier: "pro"` or `isAdmin: true`.
7. **Self-assigned invalid role**: User `uid1` creating `/users/uid1` with `role_type: "admin"`.
8. **ID Poisoning**: Creating `/users/uid1/farm_cycles/invalid.id.with.dots` or >128 char ID.
9. **Orphaned subcollection write**: Creating `/users/uid1/farm_cycles/nonexistent/cost_items/vc-1` when parent cycle does not exist.
10. **Client-forged timestamp**: Creating `farm_cycles/cycle-1` with `created_at: "2025-01-01T00:00:00Z"` instead of `request.time`.
11. **Immutable field mutation**: Updating `farm_cycles/cycle-1` to change `created_at` or `user_id`.
12. **Type / Boundary violation**: Updating `actual_expenses/exp-1` with `amount: -5000` or `description` exceeding 240 chars.
