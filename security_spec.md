# Security Specification & Payload-First TDD (`ChiaNhanh`)

## 1. Data Invariants
1. **Master Gate**: Every subcollection under `/groups/{groupId}` (`members`, `expenses`, `settlements`, `activities`) verifies active membership via `exists(/databases/$(database)/documents/groups/$(groupId)/members/$(request.auth.uid))`. Removing a member revokes all subcollection access instantaneously.
2. **Creator Exclusivity & Share-Link Integrity**: Only the group owner (or explicitly permitted member) can create share links or modify member roles. Self-joining via `/shareLinks/{tokenId}` strictly validates that the token exists, is `active == true`, belongs to `groupId`, and matches the exact `role` and `permissions` allowed by `accessMode` (`view`, `track`, `edit`). No user can self-assign `owner`.
3. **Immutable Audit Trail**: `/groups/{groupId}/activities/{activityId}` and `/groups/{groupId}/settlements/{settlementId}` forbid client updates; `activities` also forbids client deletes so edit trails cannot be tampered with.
4. **PII Isolation**: `/users/{userId}` stores email and personal banking info and is readable/writable ONLY by `request.auth.uid == userId` (never `list`).
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
6. **Strict Schema & Size Guards**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, regex ID validation (`^[a-zA-Z0-9_\-]+$`), string length limits, and bounded arrays.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing on Group Create**: `POST /groups/g1` with `ownerId: "victim_uid"` while signed in as `attacker_uid`.
2. **Self-Privilege Escalation via Share Link**: `POST /groups/g1/members/attacker_uid` using a `view`-mode share link token while requesting `role: "owner"` or `permissions.canEditExpense: true`.
3. **Shadow Field Injection**: `POST /groups/g1/expenses/e1` with valid fields plus ghost field `isAdminApproved: true`.
4. **Unverified Email Bypass**: Write attempt with `request.auth.token.email_verified == false`.
5. **PII Snooping**: `GET /users/victim_uid` as `attacker_uid`.
6. **Blanket Collection Scraping**: `LIST /groups` without `ownerId == request.auth.uid` filter, or `LIST /shareLinks` as non-creator.
7. **Unauthorized Expense Edit by Viewer**: `UPDATE /groups/g1/expenses/e1` by a member whose `permissions.canEditExpense == false`.
8. **Edit Count / Audit Trail Tampering**: `UPDATE /groups/g1/expenses/e1` attempting to keep `editCount` unchanged or mutate `createdByUid`/`createdAt`, or `UPDATE/DELETE /groups/g1/activities/a1`.
9. **Resource Poisoning (Oversized ID / String)**: `POST /groups/g1/expenses/<200-char-invalid-id>` or `title` > 120 chars.
10. **Client Timestamp Forgery**: `POST /groups/g1/expenses/e1` with backdated `createdAt` (`!= request.time`).
11. **Value Poisoning on Update**: `UPDATE /groups/g1/expenses/e1` changing `amount` to `-50000` or string `"free"`.
12. **Owner Demotion / Removal**: Non-owner or `canManageMembers` member attempting to delete or overwrite the `owner` member document.
