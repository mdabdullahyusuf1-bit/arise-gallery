'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateOtp, hashOtp, otpMatches } = require('../lib/otp');

test('generateOtp সবসময় ৬ অঙ্কের সংখ্যা (০ দিয়ে শুরু হলেও)', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) { const o = generateOtp(); assert.match(o, /^\d{6}$/); seen.add(o); }
  assert.ok(seen.size > 1900, 'র‍্যান্ডম হওয়া উচিত');
});
test('hash/verify: শুধু সঠিক ইমেইল+OTP+গোপন কী মিললেই সত্য', () => {
  const s = 'k'.repeat(40), h = hashOtp('a@x.com', '123456', s);
  assert.equal(otpMatches(h, 'a@x.com', '123456', s), true);
  assert.equal(otpMatches(h, 'a@x.com', '123457', s), false);
  assert.equal(otpMatches(h, 'b@x.com', '123456', s), false);
  assert.equal(otpMatches(h, 'a@x.com', '123456', 'z'.repeat(40)), false);
  assert.equal(otpMatches(null, 'a@x.com', '123456', s), false);
});
