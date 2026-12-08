import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true,
  },
  action: {
    type: String,
    enum: ['login', 'upload', 'share', 'revoke', 'view', 'download', 'delete', 'password_reset'],
    required: true,
    immutable: true,
  },
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    default: null,
    immutable: true,
  },
  targetUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    immutable: true,
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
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

function blockMutation() {
  throw new Error('AuditLog is append-only and cannot be modified or deleted');
}

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
