const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: {
    type: String,
    enum: [
      'new-request',
      'match',
      'help_offered',
      'help-offer',
      'status-change',
      'message',
      'badge',
      'system',
    ],
    required: true,
  },
  title: { type: String, default: 'Notification' },
  message: { type: String, required: true },
  link: { type: String, default: '' },
  relatedRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'Request' },
  relatedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Notification', notificationSchema);
