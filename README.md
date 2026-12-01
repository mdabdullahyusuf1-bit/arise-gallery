# Arise Gallery — পূর্ণ সাইট (EmailJS OTP + MongoDB ইউজার + Supabase পেমেন্ট)

| কাজ | কোথায় |
|---|---|
| Sign Up / OTP / Resend / Sign In, পাসওয়ার্ড bcrypt, JWT | Node.js + Express |
| OTP ইমেইল | EmailJS (সার্ভার থেকে REST API) |
| ইউজারের তথ্য | MongoDB Atlas |
| বিকাশ পেমেন্ট, অনুমোদন, কোর্স অ্যাক্সেস | Supabase (শুধু সার্ভার থেকে, secret key দিয়ে) |
| কোর্স তালিকা ও ভিডিও লিংক | `data/courses.json` (সার্ভারে; কেনা ছাড়া ব্রাউজারে যায় না) |

ব্রাউজার সরাসরি Supabase বা MongoDB-র সাথে কথা বলে না; সব গোপন কী শুধু সার্ভারের `.env` এ।

## ধাপ ১ — Supabase (একবারই)
1. https://supabase.com → আপনার প্রজেক্ট → **SQL Editor** → New query।
2. `supabase/setup.sql` ফাইলের পুরোটা পেস্ট করে **Run**। ("Success" আসবে।)
3. **Project Settings → API Keys → Secret keys** থেকে `sb_secret_...` কপি করুন (এটাই `SUPABASE_SECRET_KEY`)। ⚠️ এটা কাউকে দেবেন না, চ্যাটেও না।

## ধাপ ২ — EmailJS টেমপ্লেট ঠিক আছে কি না
- Email Templates → আপনার টেমপ্লেটের **To Email** ঘরে `{{to_email}}` থাকতে হবে, বার্তায় `{{otp}}`।
- Account → Security: **Allow EmailJS API for non-browser applications** অন।
- ⚠️ Private Key চ্যাটে শেয়ার হয়েছে: Account → API Keys থেকে **নতুন Private Key** বানান।

## ধাপ ৩ — নিজের কম্পিউটারে চালিয়ে দেখা
```
npm install
cp .env.example .env        # তারপর .env খুলে ফাঁকা ঘরগুলো পূরণ করুন
npm run check আপনার@ইমেইল   # MongoDB, Supabase ও EmailJS একসাথে পরীক্ষা (ইমেইলে একটি টেস্ট মেইল যাবে)
npm start                   # http://localhost:3000
```
`.env` এ যা বসাতে হবে: `MONGO_PASS`, `EMAILJS_PRIVATE_KEY` (নতুনটা), `SUPABASE_SECRET_KEY`, `ADMIN_EMAILS` (আপনার ইমেইল), এবং `JWT_SECRET`, `OTP_SECRET` (দুটি আলাদা র‍্যান্ডম; বানানোর কমান্ড `.env.example` এ)।
`npm run check` এ তিনটিই ✅ না হলে কোনটা ভুল তা সরাসরি লেখা আসবে।

## ধাপ ৪ — অ্যাডমিন হওয়া
`ADMIN_EMAILS` এ দেওয়া ইমেইল দিয়ে সাইটে একবার **Sign Up করে OTP ভেরিফাই** করুন, তারপর `/admin.html` এ ওই ইমেইল-পাসওয়ার্ডে লগইন। এখানে পেমেন্ট অনুমোদন/বাতিল হয়।

## ধাপ ৫ — অনলাইনে দেওয়া (Render, সবচেয়ে সহজ: ফ্রন্টএন্ড+ব্যাকএন্ড একসাথে)
1. কোডটা GitHub এ **Private** রিপোতে তুলুন (`.env` তুলবেন না; `.gitignore` এ আছে)।
2. render.com → New → Web Service → রিপো বাছুন। Build: `npm install` · Start: `npm start`।
3. Environment এ `.env` এর সব মান বসান (CORS_ORIGIN লাগবে না)।
4. যে লিংক পাবেন (…onrender.com) সেটাই আপনার সাইট। ফ্রি প্ল্যানে কিছুক্ষণ অব্যবহৃত থাকলে প্রথম খুলতে ~১ মিনিট লাগতে পারে।

### GitHub Pages এ ফ্রন্টএন্ড রাখতে চাইলে
Pages শুধু `public/` ফোল্ডার দেখাতে পারে, Node সার্ভার চালাতে পারে না। তাই ব্যাকএন্ড Render এ থাকতেই হবে, এবং:
- `public/config.js` এ `window.ARISE_API_BASE = 'https://আপনার-render-লিংক';`
- Render এর Environment এ `CORS_ORIGIN=https://আপনার-ইউজারনেম.github.io`
- Pages এ শুধু `public/` এর ফাইল তুলুন (`data/` ও `supabase/` পাবলিক রিপোতে দেবেন না, ওতে ভিডিও লিংক আছে)।

## নিয়মগুলো
- OTP ৬ অঙ্ক, সার্ভারে বানানো, DB তে শুধু হ্যাশ; মেয়াদ ১০ মিনিট; ৫ বার ভুলে ৩০ মিনিট ব্লক; Resend ৬০ সেকেন্ড বিরতি।
- দাম সার্ভার ঠিক করে; TrxID ইউনিক (ডেটাবেজেই); একই কোর্সে পেমেন্ট অপেক্ষমান বা কেনা থাকলে আবার জমা চলে না।
- অনুমোদনের আগে কোর্সের ভিডিও লিংক কোনোভাবেই ব্রাউজারে যায় না।
- বিকাশের টাকা আসলে এসেছে কি না সিস্টেম নিজে জানতে পারে না: আপনি বিকাশ অ্যাপে TrxID ও পরিমাণ মিলিয়ে অনুমোদন দেবেন।

## কী পরীক্ষা হয়েছে / হয়নি
- ✅ ২৫টি স্বয়ংক্রিয় টেস্ট (OTP, ব্লক, বিরতি, লগইন, পেমেন্ট নিয়ম, অ্যাক্সেস, অ্যাডমিন) পাস।
- ✅ Supabase এর SQL একটি আসল Postgres এ পরীক্ষিত (ডুপ্লিকেট TrxID, অনুমোদন একবারই, ব্রাউজার-অ্যাক্সেস বন্ধ)।
- ✅ ফ্রন্টএন্ড ব্রাউজারে পরীক্ষিত (নকল API দিয়ে): কোর্স দেখা, Sign Up → OTP → লগইন, অ্যাডমিন অনুমোদন।
- ❌ আসল MongoDB, আসল EmailJS, আসল Supabase ও Express সার্ভার এখানে চালানো যায়নি (ইন্টারনেট/প্যাকেজ ইনস্টল বন্ধ ছিল)। এগুলো `npm run check` ও প্রথম চালানোতেই যাচাই হবে।
