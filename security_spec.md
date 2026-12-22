# Memoir AI Security Specification

## 1. Data Invariants
- All personal knowledge data (`profile`, `memories`, `documents`, `chunks`, `conversations`, `messages`, `suggestions`) is strictly isolated under `/users/{userId}`.
- Every read, list, create, update, and delete operation requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`).
- Subcollection documents (`chunks`, `messages`) verify parent document existence and ownership (`get()` Master Gate) on single-document reads/writes.
- `ownerId` and `createdAt` fields are immutable on update; `createdAt` and `updatedAt` must match `request.time`.
- `suggestions` use terminal state locking: once `status` transitions from `pending` to `approved` or `dismissed`, no subsequent updates are permitted.
- Strict key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) block shadow fields.
- All string lengths and list sizes are bounded; IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Cross-tenant read: User B requests `GET /users/userA/memories/mem1`. Expected: `PERMISSION_DENIED`.
2. Unverified email write: User with `email_verified: false` creates `/users/userA/memories/mem1`. Expected: `PERMISSION_DENIED`.
3. Owner spoofing: User A creates a memory with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
4. Shadow field injection: User A creates a memory with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. Poisoned document ID: User A creates `/users/userA/memories/` with 200-char ID containing spaces/symbols. Expected: `PERMISSION_DENIED`.
6. Timestamp spoofing: User A creates a memory with client `createdAt` in the past. Expected: `PERMISSION_DENIED`.
7. Oversized description: User A creates a memory with a 10,000-character description (`> 6000`). Expected: `PERMISSION_DENIED`.
8. Unbounded tags array: User A creates a memory with 25 tags (`> 10`). Expected: `PERMISSION_DENIED`.
9. Invalid category enum: User A updates a memory with `category: "Secret"`. Expected: `PERMISSION_DENIED`.
10. Immutable field mutation: User A updates `ownerId` or `createdAt` on an existing memory. Expected: `PERMISSION_DENIED`.
11. Re-opening terminal suggestion: User A updates a `dismissed` suggestion back to `pending`. Expected: `PERMISSION_DENIED`.
12. Orphaned chunk creation: User A writes `/users/userA/documents/missingDoc/chunks/c1` where `missingDoc` does not exist. Expected: `PERMISSION_DENIED`.
