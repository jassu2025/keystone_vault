# Least-Privilege MongoDB Atlas Role for Audit Collections

In production, application-level Mongoose hooks can be bypassed if an attacker obtains the database credentials. To enforce append-only audit logs at the database layer, create a custom Atlas role (or `mongosh` role) that grants **only `insert` and `find`** on `auditlogs` and `auditchainheads` (never `update` or `remove`):

```javascript
db.createRole({
  role: 'keystoneAuditAppendOnly',
  privileges: [
    {
      resource: { db: 'keystone_vault', collection: 'auditlogs' },
      actions: ['insert', 'find'],
    },
    {
      resource: { db: 'keystone_vault', collection: 'auditchainheads' },
      actions: ['insert', 'find', 'update'], // update needed only for atomic $inc on seq
    },
  ],
  roles: [],
});
```

Assign `keystoneAuditAppendOnly` (alongside readWrite on non-audit collections) to the application's MongoDB Atlas user.
