# PROMPTS.md — AI Collaboration Log

Every time I catch an AI mistake, assumption, or security gap, I log it here:
- **What was wrong:**
- **How I noticed:**
- **The fix:**

Entries 1–9 come from a code audit of the project against G1–G5. The audit was a read-through of the code plus an offline run of `authorize()` and `computeRowHash()`. The Jest suite could not be run during the audit because `mongodb-memory-server` could not download a `mongod` binary, so the findings are not confirmed by the test suite. The prompt used to fix G3 and G5 is at the end.

---

## Log

### 1. G3: "view" grant still returns the full file
- **What was wrong:** `GET /api/documents/:id/open` streams the whole original file inline to view-level grantees. They can save it with curl or the browser, so the 403 on `/download` is only a label. The existing test only checked that `/open` returned 200 and `/download` returned 403.
- **How I noticed:** Read `handleFileAccess` in `routes/documents.js`. Both actions end in the same `openDownloadStream(...).pipe(res)`, and `authorize()` returns `allowed: true` for `open` with any grant.
- **The fix:** Add an `authorize()` action `preview` that returns `representation: 'preview'` for view grantees. Serve a downscaled, watermarked server-rendered preview, never the original bytes. Add `Cache-Control: no-store`. Add a test proving the original bytes never appear in a view grantee's response. A preview cannot stop a screenshot, and that limit is documented.

### 2. G5: audit timestamp not covered by the hash
- **What was wrong:** `computeRowHash` hashes seq, actorId, action, documentId, outcome, ipAddress and prevHash, but not `createdAt`. Changing a timestamp does not change the hash, so verification still passes.
- **How I noticed:** Read `services/audit.js` against the model, which relies on Mongoose `timestamps`. Confirmed with a probe: the hash is identical for two different `createdAt` values.
- **The fix:** Replace the automatic timestamp with an explicit immutable `ts` set once in `recordAudit`. Include `ts` in the hash. Add a test that edits `ts` through the raw collection and expects verification to fail.

### 3. G5: unkeyed hash chain and undetectable tail truncation
- **What was wrong:** The chain is plain SHA-256. Anyone with DB write access can edit an entry, recompute every later hash and still pass. Deleting the last entries is also undetected, because nothing outside the DB records the head. `THREATS.md` admits both limits, but they mean "tamper-evident" is not fully met.
- **How I noticed:** Read `verifyAuditChain`, which only checks internal links, and the "Stated Limits" section of `THREATS.md`.
- **The fix:** Use HMAC-SHA256 with a required `AUDIT_HMAC_SECRET` kept outside the database. Write periodic checkpoints (seq, rowHash, ts) to an anchor the app DB user cannot modify, such as an append-only file or a webhook. Verification compares the head with the latest anchor. Add a test for truncating the tail.

### 4. G5: not exactly one entry per action
- **What was wrong:** Three cases write nothing or lose data:
  - A share to a non-existent email returns 404 with no entry.
  - Requests refused before the handler (401, malformed id 400, CSRF 403) are unlogged.
  - A denied request for a non-existent document logs a null `documentId`, so the id that was tried is lost.
- **How I noticed:** Traced each early `return` in `routes/documents.js` and `validateObjectId`, checking whether `recordAudit` runs before it.
- **The fix:** One middleware or wrapper records exactly one entry per request to `/api/documents/*`. Add an `attemptedDocumentId` field and an `error` outcome. Return a generic share response that does not reveal whether an email exists. Add a test counting entries per request.

### 5. G5: "append-only" only partly enforced
- **What was wrong:** Model hooks block some update and delete queries. They do not block `bulkWrite`, `findOneAndReplace`, `insertMany` or document-level `.deleteOne()`. The README's DB-role advice (insert and find only) is documentation, not code.
- **How I noticed:** Compared the `blockedOps` list in `models/AuditEntry.js` against Mongoose's write APIs.
- **The fix:** Make `AuditEntry.append()` the only write path and block every other write API. Add a mongosh script that creates the app DB user with insert and find only on the audit collections. Add a test for each blocked operation.

### 6. G5: hot-spot sequence allocation and unsafe retry
- **What was wrong:** Every audit write reads the latest `seq` and inserts `seq + 1`, retrying five times with no backoff on duplicate-key errors. Concurrent requests can exhaust the retries. Retrying after a duplicate key inside a Mongo transaction is also unreliable, because the transaction is already aborted. Reads fail closed with a 500, but share, revoke and delete can return a 500 under load.
- **How I noticed:** Read `recordAudit`, then thought through two concurrent transactions. This was not load-tested because no MongoDB was available.
- **The fix:** Allocate `seq` atomically with `findOneAndUpdate` and `$inc` on a single chain-head document, inside the caller's transaction. Remove the retry loop. Add a 50-parallel-request test that expects no gaps, no forks and no 500s.

### 7. Verify endpoint leaks and can be abused
- **What was wrong:** `/:id/audit/verify` scans the whole system's audit collection into memory and returns global counts and broken sequence numbers. Any user who owns one document can call it repeatedly, and it has no rate limit.
- **How I noticed:** `verifyAuditChain()` takes no document argument, and the route only checks ownership of the document in the URL.
- **The fix:** Restrict the full-chain verify to admins on a separate route. Make the per-document verify return only document-scoped results, using a streaming cursor. Add a rate limiter to both.

### 8. G2 caveat: in-flight stream survives revoke
- **What was wrong:** A download that started before a revoke keeps streaming to completion. New requests are refused immediately, which is what the tests check.
- **How I noticed:** Read `handleFileAccess`. The grant is checked once, before `pipe`.
- **The fix (optional):** Track open streams per (document, user) and destroy them on revoke, or re-check the grant at chunk boundaries. Otherwise document that revoke applies to new requests.

### 9. Smaller issues (not in G1–G5)
- **What was wrong:**
  - Logout only clears cookies, and the JWT stays valid for 15 minutes.
  - The share route's "Target user not found" lets any uploader test which emails are registered.
  - The file-type check trusts the client-declared MIME type.
- **How I noticed:** Read `routes/auth.js`, `middleware/auth.js` and the multer `fileFilter`.
- **The fix:** Add a token version or `jti` denylist for logout. Return a generic share response (covered by entry 4). Add magic-byte sniffing on upload.

---

## Prompt used to fix G3 and G5

````text
You are hardening the TrustVault repo (Express + Mongoose + GridFS, backend in backend/src). Make guarantees G3 and G5 hold fully, server-side, with tests. Do not weaken or remove any existing behaviour or test for G1, G2 and G4. Read these first: routes/documents.js, services/authorize.js, services/audit.js, models/AuditEntry.js, middleware/auth.js, middleware/validate.js, tests/security.test.js.

## G3: A user granted "view" cannot obtain the file. Only an owner or a "download" grantee gets the original bytes.

Problem: GET /api/documents/:id/open streams the entire file inline to view-level grantees, so they can save it with curl or the browser.

Required behaviour:
1. Split the open action by level. For owners and download-level grantees, /open serves the original as today. For view-level grantees, /open must never send original bytes. It returns a server-rendered preview instead:
   - Images: re-encoded to a downscaled preview (max 1024px on the long side, JPEG q60) with a visible tiled watermark containing the viewer's email and a timestamp.
   - PDFs: rasterised page by page to the same kind of watermarked, downscaled images (for example pdftoppm or pdfjs plus sharp/canvas, whichever installs cleanly). Serve it as JSON of page images or as individual endpoints /:id/preview/:page. Cap the page count.
   - text/plain: render to a watermarked image the same way, or return it as a text/html page with no download affordance. Pick one and document it.
   - Do not allow Range requests or a content type that returns the original for view-level users.
2. Authorization changes live ONLY in services/authorize.js. Add a distinct action 'preview' and return a decision object like { allowed, status, reason, representation: 'original' | 'preview' }. The route must pick the representation from the decision, never from its own if-statement on grant.level.
3. Add Cache-Control: no-store, private and Content-Disposition: inline on previews. Add no-store on all document responses.
4. Audit: a view-level open logs action 'view'. An original-bytes download logs 'download'. Add a test asserting that a view grantee's /open response bytes never contain the original file bytes. Compare against a known unique marker string inside the test file, and check both the body and the headers.
5. Update the frontend so a view-level user sees the preview and no Download link. Treat that as UX only, since the server enforces it.
6. Update the README permission matrix and add one honest line: preview-only access cannot stop a screenshot or photo of the screen, only the transfer of the original file.

## G5: The audit trail is complete and tamper-evident. Every action writes exactly one entry (actor, action, document, timestamp). Entries cannot be altered or removed.

Fix every one of these defects:

A. Timestamp not covered by the hash. Replace Mongoose's automatic createdAt with an explicit required, immutable `ts` (ISO string or Date set once in recordAudit) and include it in computeRowHash. Add a test: changing ts via the raw collection makes verification fail.

B. Hash is unkeyed. Use HMAC-SHA256 with a required AUDIT_HMAC_SECRET (min 32 chars). Fail startup if it is missing. Keep the key out of the database. Add a canonical serialisation with a fixed field order and a version field.

C. Tail truncation undetectable. Add an external checkpoint:
   - After every N entries (configurable, default 1) write { seq, rowHash, ts } to a store the app DB credentials cannot modify. Implement a pluggable AuditAnchor interface with two implementations: (1) an append-only local file opened with the 'a' flag, and (2) an HTTPS webhook (URL from env), documented as the production choice.
   - verifyAuditChain compares the chain head with the latest anchor. It fails if the head seq is lower than the anchored seq, or if the hash at that seq differs.
   - Add a test that deletes the last entries via the raw collection and asserts verification fails.

D. Contention and unsafe retries. Remove the "read the latest seq, then insert, retry on E11000" loop. Allocate seq atomically with findOneAndUpdate({_id:'audit'}, {$inc:{seq:1}, $set:{head:...}}) on a single chain-head document. Do this inside the same transaction when a session is passed, so aborted transactions leave no gap. Add a concurrency test: 50 parallel mixed actions yield exactly 50 entries, no gaps, no forks, no 500s, and verify passes.

E. Exactly one entry per action. Today these write nothing or lose data, so fix them:
   - Unauthenticated requests (401), malformed ids (400) and CSRF failures (403) on document routes. Add a small middleware or wrapper that records exactly one deny entry for every request to /api/documents/*, whatever the outcome, with actorId null where unauthenticated.
   - Share to a non-existent target email. Log it as deny or failed, and return a generic response that does not reveal whether the email exists.
   - Upload validation failures (no file, bad MIME type, size limit).
   - Add an `attemptedDocumentId` string field so the id that was tried is kept even when the document does not exist.
   - Add an `outcome` value 'error' for requests that were allowed but failed mid-way. Never log 'allow' for something that did not happen. For downloads, log after the stream completes or errors, or log 'allow' and then a single follow-up 'error' only if you can keep "exactly one entry" true. State which approach you chose.
   - Guard against double logging, with a test that counts entries per request.

F. Immutability defence in depth.
   - Make AuditEntry's only write path a static AuditEntry.append(). Block, via pre hooks that throw: updateOne, updateMany, replaceOne, findOneAndUpdate, findOneAndReplace, findOneAndDelete, deleteOne, deleteMany, bulkWrite, insertMany (except through append), and document-level save on non-new docs, deleteOne and remove.
   - Provide scripts/atlas-audit-role.md or a mongosh script that creates the app DB user with insert and find only on the auditentries and auditchain collections. Document it as the real enforcement for anything outside the app.
   - Add tests for each blocked operation.

G. The verify endpoint. GET /:id/audit/verify currently scans the whole system, leaks global counts to any document owner, and has no rate limit. Change it so that:
   - Only admins can run the full-chain verify, on a separate route.
   - The per-document route returns only { valid, entriesForThisDocument, checkedThroughSeq } and verifies using a streaming cursor, not .find() into memory.
   - Both routes get a rate limiter.

H. Verification checks the whole chain and reports precisely: the first broken seq, the reason (gap, prevHash, rowHash, anchor mismatch), and the anchor status.

## Deliverables
- Code changes, plus updated THREATS.md rows for G3 and G5 with file and function names and the proving test names. State the remaining limits plainly (screenshots; an attacker holding both the DB and the HMAC key and the anchor).
- New tests in backend/tests/ using MongoMemoryReplSet. If the mongod binary cannot be downloaded, support MONGOMS_SYSTEM_BINARY or an env var to point at a local mongod, and document it in the README. Run the full suite and report real results. Do not claim tests pass unless you ran them.
- Do not add dependencies without saying why. Keep the existing 404-for-strangers and 403-for-grantees behaviour.
````
