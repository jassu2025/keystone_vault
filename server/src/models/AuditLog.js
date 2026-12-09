import mongoose from 'mongoose';

const ALLOW_APPEND = Symbol('ALLOW_APPEND');

const auditLogSchema = new mongoose.Schema({
  seq: {
    type: Number,
    required: true,
    unique: true,
    immutable: true,
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    immutable: true,
  },
  action: {
    type: String,
    enum: ['login', 'upload', 'share', 'revoke', 'view', 'download', 'delete', 'password_reset', 'request_denied'],
    required: true,
    immutable: true,
  },
  outcome: {
    type: String,
    enum: ['allow', 'deny', 'error'],
    required: true,
    default: 'allow',
    immutable: true,
  },
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    default: null,
    immutable: true,
  },
  attemptedDocumentId: {
    type: String,
    default: null,
    immutable: true,
  },
  targetUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    immutable: true,
  },
  ts: {
    type: Date,
    required: true,
    immutable: true,
  },
  prevHash: {
    type: String,
    required: true,
    immutable: true,
  },
  hash: {
    type: String,
    required: true,
    immutable: true,
  },
});

auditLogSchema.index({ documentId: 1, seq: 1 });
auditLogSchema.index({ actorId: 1, seq: 1 });

function blockMutation() {
  throw new Error('AuditLog is append-only: updates and deletes are forbidden');
}

for (const hook of [
  'updateOne',
  'updateMany',
  'replaceOne',
  'findOneAndUpdate',
  'findOneAndReplace',
  'findOneAndDelete',
  'deleteOne',
  'deleteMany',
]) {
  auditLogSchema.pre(hook, blockMutation);
}

auditLogSchema.pre('insertMany', function (next, docs, options) {
  if (options && options[ALLOW_APPEND]) {
    return next();
  }
  return next(new Error('AuditLog is append-only: use AuditLog.append()'));
});

auditLogSchema.pre('save', function (next) {
  if (!this.isNew) {
    return next(new Error('AuditLog is append-only: existing entries cannot be modified'));
  }
  return next();
});

auditLogSchema.pre('deleteOne', { document: true, query: false }, blockMutation);
auditLogSchema.pre('remove', { document: true, query: false }, blockMutation);

auditLogSchema.statics.append = async function append(entry, session = null) {
  const doc = new this(entry);
  return doc.save({ session });
};

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
