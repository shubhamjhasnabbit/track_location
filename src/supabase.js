import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// An expired or used email link comes back with an error in the address.
// Read it before createClient, which handles and clears that part of the address.
export const linkFailed = new URLSearchParams(window.location.hash.slice(1)).has('error');

export const supabase = url && key ? createClient(url, key) : null;

const messages = {
  invalid_credentials: 'That email and password do not match. Try again, or reset your password.',
  email_not_confirmed: 'Open the link we emailed you first. No email? Create the account again to get a new link.',
  user_already_exists: 'There is already an account with this email. Log in instead.',
  weak_password: 'Choose a longer password that is harder to guess.',
  same_password: 'Choose a password you have not used here before.',
  email_address_invalid: 'Check the email address and try again.',
  email_address_not_authorized: 'We cannot send email to this address yet.',
  '22P02': 'This link is not complete. Check it and try again.',
  over_email_send_rate_limit: 'Too many emails were sent. Wait an hour, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
};

const offline = 'Could not reach our server. Try another network (switch between Wi-Fi and mobile data), then try again.';

export function explain(error) {
  // Supabase uses this error for both a failed connection (status 0) and a fault on its side (500 and up).
  if (error.name === 'AuthRetryableFetchError' && error.status >= 500) {
    return `Your internet is fine, but our server had a problem (${error.status}: ${error.message}). Try again in a few minutes.`;
  }
  if (error.name === 'AuthRetryableFetchError') return offline;
  if (error.code === 'P0001') return `${error.message}.`; // written by our own database functions
  if (/failed to fetch|networkerror|load failed/i.test(error.message)) return offline;
  return messages[error.code] ?? `Something went wrong: ${error.message}`;
}
