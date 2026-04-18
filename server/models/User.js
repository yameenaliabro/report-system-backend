const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['need-help', 'can-help', 'both'], default: 'both' },
  avatar: { type: String, default: '' },
  bio: { type: String, default: '' },
  skills: [String],
  needHelpWith: [String],
  location: { type: String, default: '' },
  trustScore: { type: Number, default: 50 },
  badges: [{ type: String }],
  helpGiven: { type: Number, default: 0 },
  helpReceived: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  isAdmin: { type: Boolean, default: false },
  onboarded: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('User', userSchema);
