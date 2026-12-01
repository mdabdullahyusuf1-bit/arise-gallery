'use strict';
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name:          { type: String, required: true, trim: true, maxlength: 80 },
  email:         { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password:      { type: String, required: true, select: false },   // bcrypt hash
  otp:           { type: String, default: null, select: false },    // OTP এর HMAC হ্যাশ
  otpExpires:    { type: Date, default: null },
  otpTries:      { type: Number, default: 0 },
  verified:      { type: Boolean, default: false },
  createdAt:     { type: Date, default: Date.now },
  // নিচের দুটি ঘর আপনার স্কিমার বাইরে যোগ করা হয়েছে: Resend এর ৬০ সেকেন্ড বিরতি ও ৫ বার ভুলের ব্লকের জন্য দরকার
  lastOtpSentAt: { type: Date, default: null },
  blockedUntil:  { type: Date, default: null },
});

// যাচাই না হওয়া অ্যাকাউন্ট ২৪ ঘণ্টা পর নিজে মুছে যাবে (ডেটাবেজ পরিষ্কার থাকে)
userSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400, partialFilterExpression: { verified: false } });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
