import { createHmac, timingSafeEqual } from 'node:crypto';

/** How far a delivery's `webhook-timestamp` may be from now, in seconds (Standard Webhooks). */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export interface WebhookSignatureHeaders {
	id: string | undefined;
	timestamp: string | undefined;
	signature: string | undefined;
}

/**
 * Whether a delivery was signed by Magnetly, after Standard Webhooks
 * (https://www.standardwebhooks.com): `v1,` then the base64 HMAC-SHA256 of
 * `<webhook-id>.<webhook-timestamp>.<raw body>`, keyed by the base64-decoded part of the
 * signing secret after `whsec_`. Several signatures may come space-separated (rotation):
 * any one will do. `nowSeconds` is the current Unix time, passed in for testing.
 */
export function verifyWebhookSignature(
	headers: WebhookSignatureHeaders,
	rawBody: string,
	signingSecret: string,
	nowSeconds: number,
	toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
): boolean {
	const { id, timestamp, signature } = headers;
	if (!id || !timestamp || !signature || !signingSecret) return false;
	if (!/^\d+$/.test(timestamp)) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;

	const key = Buffer.from(signingSecret.replace(/^whsec_/, ''), 'base64');
	if (key.length === 0) return false;
	const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();

	return signature.split(' ').some((entry) => {
		const [version, value] = entry.split(',');
		if (version !== 'v1' || !value) return false;
		const received = Buffer.from(value, 'base64');
		return received.length === expected.length && timingSafeEqual(received, expected);
	});
}

/** Reads one header of an incoming request, whatever its case or repetition. */
export function headerValue(
	headers: Record<string, string | string[] | undefined>,
	name: string,
): string | undefined {
	const wanted = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() !== wanted) continue;
		return Array.isArray(value) ? value.join(' ') : value;
	}
	return undefined;
}
