# Security Specification — NusaHR Firestore Rules

## 1. Data Invariants
1. Only authenticated Admin users (documented in `/admins/{uid}` or verified bootstrapped admin `arizo4212@gmail.com`) may create, update, or delete master records (`positions`, `employees`, `work_schedules`, `payroll_records`) or approve/reject `leave_requests`.
2. Employees may only read their own `/employees/{uid}` profile, read `/work_schedules`, and read/list their own `attendance`, `attendance_photos`, `leave_requests`, and `payroll_records` filtered by `uid == request.auth.uid`.
3. Employees cannot modify their own `dailyRate`, `isActive`, `essEnabled`, `positionId`, `annualLeaveQuota`, or create/modify `admins` documents.
4. Employees may only create `attendance` records for themselves (`uid == request.auth.uid`) with `isEligibleForPay == false` and update their own open attendance record solely to perform Clock-Out (`clockOutAt`, `clockOutTimeStr`, `clockOutPhotoId`, `isEligibleForPay == true`, `updatedAt`).
5. Employees may only create `leave_requests` for themselves (`uid == request.auth.uid`) with initial `status == 'Menunggu'` and cannot modify `status` after creation.
6. Once a `leave_requests` document reaches terminal status (`Disetujui` or `Ditolak`), non-admins cannot update it.
7. Every timestamp (`createdAt`, `updatedAt`, `capturedAt`) on create/update must equal `request.time` (no client-forged timestamps).

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Escalation**: Unprivileged employee posts `{ uid: empUid, role: 'admin', ... }` to `/admins/{empUid}`.
2. **Salary Manipulation**: Employee updates `/employees/{empUid}` with `{ dailyRate: 9999999, updatedAt: request.time }`.
3. **Attendance Identity Spoofing**: Employee A creates `/attendance/empB_2026-12-10` with `uid: 'empB'`.
4. **Shadow Field Injection on Clock-In**: Employee creates attendance with an extra undeclared field `{ hackFlag: true }`.
5. **Unverified Clock-In Pay Fraud**: Employee creates initial Clock-In record with `isEligibleForPay: true` and `clockOutTimeStr: ''`.
6. **Self-Approving Leave**: Employee creates `/leave_requests/req1` with `status: 'Disetujui'`, or updates existing `status` from `'Menunggu'` to `'Disetujui'`.
7. **Post-Approval Leave Tampering**: Employee updates a `'Disetujui'` leave request to increase `totalDays` from 1 to 30.
8. **Cross-Employee PII / Photo Read**: Employee A queries or reads `/employees/{empB}` or `/attendance_photos/{empBPhoto}`.
9. **Blanket List Query Scraping**: Employee queries `collection(db, 'attendance')` without `where('uid', '==', auth.uid)`.
10. **Path ID Poisoning**: Attacker writes to `/positions/../../../../etc/passwd` or a 1,500-character document ID.
11. **Timestamp Forgery**: Employee creates attendance with `createdAt: Timestamp(2020, 1, 1)` instead of `serverTimestamp()`.
12. **Email Spoofing Without Verification**: User with unverified token `email: 'arizo4212@gmail.com', email_verified: false` attempts admin write.
