'use strict';
/**
 * Sign Up / OTP Verify / Resend OTP / Sign In এর পুরো নিয়ম এখানে।
 * Express বা Mongoose সরাসরি ব্যবহার করে না (সবকিছু বাইরে থেকে দেওয়া হয়), তাই আলাদাভাবে পরীক্ষা করা যায়।
 */
const { RULES, generateOtp, hashOtp, otpMatches } = require('./otp');
const { AppError, validateEmail, validateSignup, validateOtpFormat } = require('./validators');

function createAuthService({
  User, mailer, hashPassword, comparePassword, signToken, otpSecret,
  now = () => Date.now(), randomOtp = generateOtp,
}) {
  const ceilSecs = (ms) => Math.max(1, Math.ceil(ms / 1000));
  const publicUser = (u) => ({ id: String(u._id ?? u.id), name: u.name, email: u.email, verified: !!u.verified });
  let dummyHash; // ইমেইল না মিললেও একই সময় লাগানোর জন্য (টাইমিং দেখে ইমেইল চেনা আটকাতে)
  const getDummy = () => (dummyHash ||= hashPassword('dummy-password-for-timing'));

  const throwBlocked = (ms) => {
    const mins = Math.ceil(ms / 60000);
    throw new AppError(429, `অনেকবার ভুল OTP দেওয়া হয়েছে। ${mins} মিনিট পর আবার চেষ্টা করুন।`, { code: 'BLOCKED', retryAfter: ceilSecs(ms) });
  };

  /** নতুন OTP বানিয়ে ইমেইলে পাঠায়। ৬০ সেকেন্ডের বিরতি এখানেই নিশ্চিত হয়। */
  async function issueOtp(user) {
    const t = now();
    if (user.blockedUntil && user.blockedUntil.getTime() > t) throwBlocked(user.blockedUntil.getTime() - t);

    // "স্লট দখল": একসঙ্গে অনেক অনুরোধ এলেও শুধু একটিই পাস করবে
    const claimed = await User.findOneAndUpdate(
      { _id: user._id, $or: [{ lastOtpSentAt: null }, { lastOtpSentAt: { $lte: new Date(t - RULES.RESEND_COOLDOWN_MS) } }] },
      { $set: { lastOtpSentAt: new Date(t) } },
      { new: false },
    );
    if (!claimed) {
      const fresh = await User.findOne({ _id: user._id });
      const wait = fresh && fresh.lastOtpSentAt ? RULES.RESEND_COOLDOWN_MS - (t - fresh.lastOtpSentAt.getTime()) : RULES.RESEND_COOLDOWN_MS;
      throw new AppError(429, `নতুন OTP চাইতে ${ceilSecs(wait)} সেকেন্ড অপেক্ষা করুন।`, { code: 'COOLDOWN', retryAfter: ceilSecs(wait) });
    }

    const otp = randomOtp();
    await User.updateOne({ _id: user._id }, {
      $set: { otp: hashOtp(user.email, otp, otpSecret), otpExpires: new Date(t + RULES.OTP_TTL_MS), otpTries: 0 },
    });
    try {
      await mailer.sendOtp(user.email, otp);
    } catch (err) {
      console.error('[OTP mail failed]', err.message);
      // মেইল না গেলে বিরতি ধরে রাখা হয় না, যাতে ব্যবহারকারী সঙ্গে সঙ্গে আবার চেষ্টা করতে পারে
      await User.updateOne({ _id: user._id }, { $set: { lastOtpSentAt: null, otp: null, otpExpires: null } });
      throw new AppError(502, 'ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    }
  }

  async function signup(input) {
    const { name, email, password } = validateSignup(input);
    let user = await User.findOne({ email });
    if (user && user.verified) throw new AppError(409, 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। Sign In করুন।');

    const hash = await hashPassword(password);
    if (!user) {
      try {
        user = await User.create({ name, email, password: hash });
      } catch (e) {
        if (!(e && e.code === 11000)) throw e;
        user = await User.findOne({ email });
        if (!user || user.verified) throw new AppError(409, 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। Sign In করুন।');
      }
    } else {
      // যাচাই না হওয়া পুরনো অ্যাকাউন্টে নতুন নাম ও পাসওয়ার্ড বসে
      await User.updateOne({ _id: user._id }, { $set: { name, password: hash } });
    }
    await issueOtp(user);
    return { status: 201, body: { ok: true, email, resendIn: RULES.RESEND_COOLDOWN_MS / 1000, message: 'আপনার ইমেইলে ৬ অঙ্কের OTP পাঠানো হয়েছে।' } };
  }

  async function verifyOtp(input = {}) {
    const email = validateEmail(input.email);
    const otp = validateOtpFormat(input.otp);
    const bad = () => new AppError(400, 'OTP ঠিক নয় বা মেয়াদ শেষ। নতুন OTP চেয়ে নিন।', { code: 'EXPIRED' });

    const user = await User.findOne({ email });
    if (!user) throw bad();
    if (user.verified) return { status: 200, body: { ok: true, alreadyVerified: true, message: 'অ্যাকাউন্ট আগেই ভেরিফাই করা হয়েছে। Sign In করুন।' } };

    const t = now();
    if (user.blockedUntil && user.blockedUntil.getTime() > t) throwBlocked(user.blockedUntil.getTime() - t);

    // একটি চেষ্টা "দখল" করা (atomic)। একসঙ্গে ১০০ অনুরোধ পাঠালেও ৫টির বেশি গণনা হবে না।
    const claimed = await User.findOneAndUpdate(
      { _id: user._id, verified: false, otp: { $ne: null }, otpExpires: { $gt: new Date(t) }, otpTries: { $lt: RULES.MAX_TRIES } },
      { $inc: { otpTries: 1 } },
      { new: true },
    ).select('+otp');

    const blockNow = async () => {
      await User.updateOne({ _id: user._id }, { $set: { blockedUntil: new Date(now() + RULES.BLOCK_MS), otp: null, otpExpires: null } });
      throwBlocked(RULES.BLOCK_MS);
    };

    if (!claimed) {
      const fresh = await User.findOne({ _id: user._id });
      const stillValid = fresh && fresh.otpExpires && fresh.otpExpires.getTime() > t;
      if (stillValid && fresh.otpTries >= RULES.MAX_TRIES) await blockNow();
      throw bad();
    }

    if (!otpMatches(claimed.otp, email, otp, otpSecret)) {
      const left = RULES.MAX_TRIES - claimed.otpTries;
      if (left <= 0) await blockNow();
      throw new AppError(400, `OTP ঠিক নয়। আর ${left} বার চেষ্টা করতে পারবেন।`, { code: 'WRONG_OTP', attemptsLeft: left });
    }

    const done = await User.findOneAndUpdate(
      { _id: user._id, verified: false },
      { $set: { verified: true, otp: null, otpExpires: null, otpTries: 0, blockedUntil: null, lastOtpSentAt: null } },
      { new: true },
    );
    if (!done) return { status: 200, body: { ok: true, alreadyVerified: true, message: 'অ্যাকাউন্ট আগেই ভেরিফাই করা হয়েছে। Sign In করুন।' } };
    return { status: 200, body: { ok: true, message: 'ভেরিফাই সফল হয়েছে!', token: signToken(done), user: publicUser(done) } };
  }

  async function resendOtp(input = {}) {
    const email = validateEmail(input.email);
    const user = await User.findOne({ email });
    if (user && !user.verified) await issueOtp(user);
    // অ্যাকাউন্ট আছে কি না বোঝা যাবে না, সবসময় একই উত্তর
    return { status: 200, body: { ok: true, resendIn: RULES.RESEND_COOLDOWN_MS / 1000, message: 'যদি এই ইমেইলে যাচাইহীন অ্যাকাউন্ট থাকে, নতুন OTP পাঠানো হয়েছে।' } };
  }

  async function login(input = {}) {
    const email = validateEmail(input.email);
    const password = typeof input.password === 'string' ? input.password : '';
    const user = await User.findOne({ email }).select('+password');
    const passOk = await comparePassword(password, user ? user.password : await getDummy());
    if (!user || !passOk) throw new AppError(401, 'ইমেইল বা পাসওয়ার্ড ঠিক নয়।');
    if (!user.verified) {
      throw new AppError(403, 'আপনার ইমেইল এখনো ভেরিফাই করা হয়নি। OTP দিয়ে ভেরিফাই করুন।', { code: 'NOT_VERIFIED', email });
    }
    return { status: 200, body: { ok: true, token: signToken(user), user: publicUser(user) } };
  }

  async function me(userId) {
    const user = await User.findOne({ _id: userId });
    if (!user || !user.verified) throw new AppError(401, 'আবার Sign In করুন।');
    return { status: 200, body: { ok: true, user: publicUser(user) } };
  }

  return { signup, verifyOtp, resendOtp, login, me };
}

module.exports = { createAuthService };
