const mongoose = require('mongoose');

const SummarySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  videoId: {
    type: String,
    required: true
  },
  videoTitle: {
    type: String,
    required: true
  },
  videoUrl: {
    type: String,
    required: true
  },
  thumbnailUrl: {
    type: String
  },
  transcript: [{
    text: String,
    start: Number,
    duration: Number
  }],
  fullText: {
    type: String
  },
  summary: {
    type: String
  },
  topics: [{
    type: String
  }],
  language: {
    type: String,
    default: 'en'
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  error: {
    type: String
  },
  processingTime: {
    type: Number
  }
}, {
  timestamps: true
});

// Index for faster queries
SummarySchema.index({ user: 1, createdAt: -1 });
SummarySchema.index({ videoId: 1 });

module.exports = mongoose.model('Summary', SummarySchema);