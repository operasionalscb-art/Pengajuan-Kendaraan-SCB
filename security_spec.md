# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants (SCB-GO)
1. **Verified Email Mandate**: No read, list, create, update, or delete operation across any Firestore collection is permitted unless `request.auth != null && request.auth.token.email_verified == true`.
2. **Server-Authoritative Role & Active Status**: User roles (`Pemohon`, `Operator`, `Super Admin`) and active state (`isActive == true`) are verified server-side against `/admins/{uid}` and `/staff_roles/{emailKey}` (never trusted from client-supplied claims or frontend dropdowns).
3. **Closed Privilege Escalation on Self-Signup**: Self-registered users (`Daftar Akun`) may only create their own `/users/{verifiedEmail}` and `/staff_roles/{emailKey}` documents with `role == 'Pemohon'`, `status == 'Menunggu Persetujuan'`, and `isActive == false`, preventing self-promotion or immediate access before Super Admin approval.
4. **PII Isolation (`/users`)**: Staff profile reads (`get` and `list`) are restricted to the document owner (`email == verifiedEmail()`) or a verified active Super Admin.
5. **Booking Integrity & Ownership**: Creating a booking requires an existing referenced vehicle in `/vehicles/{kendaraan_id}`, matching `created_by_uid == request.auth.uid` and `created_by_email == verifiedEmail()`, and non-admin creators cannot set initial status to `'Disetujui'` or `'Selesai'`.
6. **Immutable Audit Fields & Schema Strictness**: Every write passes a dedicated `isValid[Entity](incoming())` helper enforcing strict `hasAll` / `hasOnly` keys, field types, and bounded string/list sizes. Updates enforce `affectedKeys().hasOnly(...)` per action tier and preserve immutable keys (`id`, `created_at`, `created_by_uid`, `email`).

---

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Unauthenticated request (`auth: null`) attempting to read `/bookings` or write `/vehicles/V001`. -> Expected: `PERMISSION_DENIED`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempting to read `/bookings` or create `/users/attacker@baznas.sch.id`. -> Expected: `PERMISSION_DENIED`.
3. **Email Spoofing Admin Bypass**: Authenticated user with `email: 'operasional.scb@gmail.com'` and `email_verified: false` attempting to read `/users` or write `/vehicles`. -> Expected: `PERMISSION_DENIED`.
4. **Self-Signup Role Escalation**: Verified user creating `/users/user@baznas.sch.id` with `{ role: 'Super Admin', status: 'Disetujui', isActive: true }`. -> Expected: `PERMISSION_DENIED`.
5. **Deactivated Staff Access**: Verified user whose `/staff_roles/{emailKey}` has `isActive: false` attempting to read `/bookings` or create a booking. -> Expected: `PERMISSION_DENIED`.
6. **Own Profile Role Escalation Update**: Verified active `Pemohon` attempting to update `/users/pemohon@baznas.sch.id` with `{ role: 'Super Admin', isActive: true }`. -> Expected: `PERMISSION_DENIED`.
7. **PII Cross-User Read**: Verified active `Pemohon` attempting `getDoc` on `/users/otherstaff@baznas.sch.id` or blanket `list` of `/users`. -> Expected: `PERMISSION_DENIED`.
8. **Shadow Field ("Ghost Field") Injection**: Verified active `Pemohon` creating `/bookings/B-999` with an undeclared ghost field `{ isApprovedBySystem: true }`. -> Expected: `PERMISSION_DENIED`.
9. **Booking Identity Spoofing**: Verified active `Pemohon` creating `/bookings/B-998` with `created_by_uid: 'another-uid'` or `status: 'Disetujui'`. -> Expected: `PERMISSION_DENIED`.
10. **Orphaned Booking Reference**: Verified active `Pemohon` creating `/bookings/B-997` with `kendaraan_id: 'NON_EXISTENT_VEHICLE'`. -> Expected: `PERMISSION_DENIED`.
11. **Path Variable Poisoning**: Attempting to write `/bookings/INVALID$ID*WITH#BAD_CHARS` or a >128-character document ID. -> Expected: `PERMISSION_DENIED`.
12. **Resource Exhaustion / Value Poisoning**: Attempting to write a 10,000-character string in `bookings.kegiatan` or >60 entries in `daftar_penumpang`, or updating `bookings` as non-admin after status reaches `'Disetujui'`. -> Expected: `PERMISSION_DENIED`.
