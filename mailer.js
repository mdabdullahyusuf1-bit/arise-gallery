'use strict';
/**
 * EmailJS REST API দিয়ে OTP পাঠানো (সার্ভার থেকে)।
 * EmailJS ড্যাশবোর্ডে Account > Security এ "Allow EmailJS API for non-browser applications" চালু থাকতে হবে।
 * Template এর "To Email" ঘরে {{to_email}} এবং লেখার মধ্যে {{otp}} থাকতে হবে।
 */
const ENDPOINT = 'https://api.emailjs.com/api/v1.0/email/send';

function createMailer(cfg) {
  return {
    async sendOtp(toEmail, otp) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 10_000);
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctl.signal,
          body: JSON.stringify({
            service_id: cfg.serviceId,
            template_id: cfg.templateId,
            user_id: cfg.publicKey,
            accessToken: cfg.privateKey,
            template_params: { to_email: toEmail, otp },
          }),
        });
        if (!res.ok) {
          const text = (await res.text()).slice(0, 200);
          throw new Error(`EmailJS ${res.status}: ${text}`);
        }
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

module.exports = { createMailer };
