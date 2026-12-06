# Threat Model — Keystone Vault

| Threat | How It's Attacked | What Stops It | Proving Test |
|---|---|---|---|
| **IDOR / Document Enumeration** | User B guesses or iterates `documentId`s on `/api/documents/:id`, `/view`, or `/download` | Central `getAccess(user, documentId)` checks DB on every request and returns `404` (never `403`) for missing, malformed, or unauthorized IDs | `vault.test.js`: `User B cannot see User A documents; malformed IDs also return 404` |
| **Privilege Escalation (Mass Assignment)** | Attacker sends `role: "admin"` on signup or `ownerId` on upload | Zod validation + explicit field allowlisting in `auth.js` and `documents.js` | `auth.test.js`: `POST /api/auth/signup ignores role in request body` |
| **NoSQL Injection** | Attacker sends `{"$ne": null}` in login email/password | Zod string-only schemas + `express-mongo-sanitize` | `auth.test.js`: `POST /api/auth/login rejects NoSQL injection objects` |
| **View-Only Bypass** | User with `view` permission requests `/api/documents/:id/download` directly | `getAccess` sets `canDownload: false` for `view` shares; `/download` returns `404` | `vault.test.js`: `View user can view with security headers but cannot download` |
| **Stale Access After Revoke** | Revoked user replays old `/view` or `/download` URL | No signed links or cached tokens; `getAccess` queries `Share` collection on every request | `vault.test.js`: `revoke kills URL immediately` |
| **Admin Over-Privilege** | Admin attempts to read private file contents | `getAccess` grants admin `canShare`/`canRevoke`/`canDelete`/`canReadAudit`, but `canView`/`canDownload` require an explicit `Share` | `vault.test.js`: `Admin cannot view/download unless shared` |
| **Stored XSS via Uploaded File** | Attacker uploads HTML/SVG or crafted file and opens `/view` | Strict MIME allowlist (`pdf`, `png`, `jpg`, `txt`), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` | `vault.test.js`: `View user can view with security headers` |
| **CSRF on Cookie Auth** | Cross-site form/fetch submits write request using `kv_session` cookie | `sameSite: 'strict'` cookie + `csrfCheck` requiring `X-Requested-With` header on all non-GET/HEAD/OPTIONS `/api` routes | `auth.test.js`: `POST without X-Requested-With header is rejected with 403` |
| **Audit Log Tampering** | Attacker or rogue admin modifies/deletes an audit entry | `AuditLog` has no update/delete routes, Mongoose hooks block mutations, and SHA-256 `prevHash`/`hash` chain detects any DB-level edit | `vault.test.js`: `tampering breaks verify` |
