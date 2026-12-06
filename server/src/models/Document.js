import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 200,
  },
  originalName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 255,
  },
  mimeType: {
    type: String,
    required: true,
    enum: ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'],
  },
  size: {
    type: Number,
    required: true,
    min: 1,
    max: 10 * 1024 * 1024,
  },
  gridFsId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    immutable: true,
  },
});

export const Document = mongoose.model('Document', documentSchema);
