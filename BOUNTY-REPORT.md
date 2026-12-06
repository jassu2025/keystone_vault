# Keystone Vault — Bug Bounty & Security Audit Report

## Summary Table
| ID | Title | Severity | Affected Route | Status |
|---|---|---|---|---|
| KV-01 | Parallel audit writes fork SHA-256 hash chain | Medium | `server/src/utils/audit.js` (`recordAudit`) | Fixed |
| KV-02 | Empty file upload returns 500 ValidationError | Low | `POST /api/documents` | Fixed |

## Findings

### KV-01 — Parallel audit writes fork SHA-256 hash chain
- **Severity**: Medium
- **Affected**: `server/src/utils/audit.js` (`recordAudit`)
- **Steps to Reproduce**: Fire 20 concurrent `GET /api/documents/:id/view` requests; `GET /api/admin/audit/verify` returned `{ valid: false, reason: "prevHash mismatch" }`.
- **Impact**: Concurrent security events could fork the tamper-evident audit chain, causing false tamper alerts.
- **Fix**: Serialized `recordAudit` calls through an in-process promise queue (`auditQueue`) so each entry reads the committed `prevHash` of the previous entry.
- **Test**: `bounty.test.js`: `20-21. Audit chain survives 20 parallel actions without forking`
- **Status**: Fixed & Verified

### KV-02 — Empty file upload returns 500 ValidationError
- **Severity**: Low
- **Affected**: `POST /api/documents` (`server/src/routes/documents.js`)
- **Steps to Reproduce**: Upload a 0-byte `.txt` file; Mongoose `min: 1` on `size` threw a `ValidationError` resulting in HTTP `500`.
- **Impact**: Unhandled 500 error on malformed upload.
- **Fix**: Added explicit `req.file.size === 0` check returning `400 Bad Request`.
- **Test**: `bounty.test.js`: `18. Disallowed upload types, empty file, and security headers`
- **Status**: Fixed & Verified

## Tested and Held
- **IDOR & 404 Uniformity**: Unshared users, view-only users on restricted routes, malformed IDs, and random ObjectIds all return `404` with no stack trace.
- **Mass Assignment & Privilege Escalation**: `role`, `ownerId`, `gridFsId` in request bodies are ignored.
- **Admin Least Privilege**: Admin can share/revoke/delete/read audit, but receives `404` on `/view` and `/download` for unshared files.
- **Immediate Revocation & Delete**: Revoke and Delete take effect immediately on all subsequent requests.
- **JWT & CSRF**: Tampered, `alg: "none"`, wrong-secret, and deleted-user JWTs return `401`; missing `X-Requested-With` on writes returns `403`.

## Known Limits
- A `view`-only user can still screenshot the screen or use browser-level print/save features on rendered content; server-side access control cannot prevent client-side screen capture.
