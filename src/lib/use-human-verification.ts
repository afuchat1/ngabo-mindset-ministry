import { useCallback, useRef, useState } from 'react';

import { humanVerificationRequired } from '@/lib/human-verification-mode';

/**
 * Cloudflare Turnstile tokens can only be checked once, but a successful check
 * marks the browser as verified for the whole sign-in session (the Worker sets
 * a short-lived signed cookie). The widget therefore stays on "Success!" and is
 * only reset when a token is actually rejected.
 */
export function useHumanVerification() {
  const [resetSignal, setResetSignal] = useState(0);
  const tokenRef = useRef('');
  const hadVerifiedSession = useRef(false);

  const onToken = useCallback((value: string) => {
    tokenRef.current = value;
  }, []);

  const requireVerification = useCallback(async () => {
    if (!humanVerificationRequired) return;
    const token = tokenRef.current;
    let response: Response;
    try {
      response = await fetch('/api/verify-human', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
        credentials: 'same-origin',
      });
    } catch {
      throw new Error('Could not reach the verification service. Check your connection and try again.');
    }
    if (response.ok) {
      hadVerifiedSession.current = true;
      tokenRef.current = '';
      return;
    }
    tokenRef.current = '';
    if (token || hadVerifiedSession.current) {
      hadVerifiedSession.current = false;
      setResetSignal(value => value + 1);
      throw new Error('Human verification expired. Please complete the check again.');
    }
    throw new Error('Please complete the human verification check before continuing.');
  }, []);

  return { onToken, resetSignal, requireVerification };
}
