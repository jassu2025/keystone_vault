import mongoose from 'mongoose';

const auditChainHeadSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true,
  },
  seq: {
    type: Number,
    required: true,
    default: 0,
  },
});

export const AuditChainHead = mongoose.model('AuditChainHead', auditChainHeadSchema);
