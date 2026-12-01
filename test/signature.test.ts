import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { headerValue, verifyWebhookSignature } from '../nodes/shared/signature';

const keyBytes = Buffer.from('magnetly-test-signing-key-32byte');
const secret = `whsec_${keyBytes.toString('base64')}`;
const id = 'dlv_06e1a2b3c4d5e6f7g8h9j0k1m2';
const timestamp = 1796113924;
const body = '{"type":"lead.created","timestamp":"2026-12-01T10:12:05.120Z","data":{"id":"ses_1"}}';

function sign(key: Buffer, content: string): string {
	return `v1,${createHmac('sha256', key).update(content).digest('base64')}`;
}

const signature = sign(keyBytes, `${id}.${timestamp}.${body}`);
const headers = { id, timestamp: String(timestamp), signature };

describe('verifyWebhookSignature', () => {
	it('accepts a delivery signed with the secret', () => {
		expect(verifyWebhookSignature(headers, body, secret, timestamp)).toBe(true);
	});

	it('accepts the Standard Webhooks reference vector', () => {
		const vector = {
			key: ['whsec', 'MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw'].join('_'),
			id: 'msg_p5jXN8AQM9LWM0D4loKWxJek',
			timestamp: 1614265330,
			body: '{"test": 2432232314}',
			signature: 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
		};
		expect(
			verifyWebhookSignature(
				{ id: vector.id, timestamp: String(vector.timestamp), signature: vector.signature },
				vector.body,
				vector.key,
				vector.timestamp,
			),
		).toBe(true);
	});

	it('accepts any one of several space-separated signatures (rotation)', () => {
		const other = sign(
			Buffer.from('another-key-another-key-another!'),
			`${id}.${timestamp}.${body}`,
		);
		const rotated = { ...headers, signature: `${other} ${signature}` };
		expect(verifyWebhookSignature(rotated, body, secret, timestamp)).toBe(true);
	});

	it('refuses a body changed after signing', () => {
		expect(verifyWebhookSignature(headers, body.replace('ses_1', 'ses_2'), secret, timestamp)).toBe(
			false,
		);
	});

	it('refuses another secret, id or timestamp', () => {
		const otherSecret = `whsec_${Buffer.from('not-the-right-key-not-the-right!').toString('base64')}`;
		expect(verifyWebhookSignature(headers, body, otherSecret, timestamp)).toBe(false);
		expect(verifyWebhookSignature({ ...headers, id: 'dlv_other' }, body, secret, timestamp)).toBe(
			false,
		);
		expect(
			verifyWebhookSignature(
				{ ...headers, timestamp: String(timestamp + 1) },
				body,
				secret,
				timestamp,
			),
		).toBe(false);
	});

	it('refuses a timestamp more than 5 minutes away, either way', () => {
		expect(verifyWebhookSignature(headers, body, secret, timestamp + 300)).toBe(true);
		expect(verifyWebhookSignature(headers, body, secret, timestamp + 301)).toBe(false);
		expect(verifyWebhookSignature(headers, body, secret, timestamp - 301)).toBe(false);
	});

	it('refuses missing headers, an empty secret, another version or a malformed timestamp', () => {
		expect(verifyWebhookSignature({ ...headers, id: undefined }, body, secret, timestamp)).toBe(
			false,
		);
		expect(
			verifyWebhookSignature({ ...headers, signature: undefined }, body, secret, timestamp),
		).toBe(false);
		expect(verifyWebhookSignature(headers, body, '', timestamp)).toBe(false);
		expect(verifyWebhookSignature(headers, body, 'whsec_', timestamp)).toBe(false);
		expect(
			verifyWebhookSignature(
				{ ...headers, signature: signature.replace('v1,', 'v2,') },
				body,
				secret,
				timestamp,
			),
		).toBe(false);
		expect(
			verifyWebhookSignature({ ...headers, timestamp: `${timestamp}.0` }, body, secret, timestamp),
		).toBe(false);
	});
});

describe('headerValue', () => {
	it('reads a header whatever its case, joining repeated values', () => {
		expect(headerValue({ 'Webhook-Id': 'dlv_1' }, 'webhook-id')).toBe('dlv_1');
		expect(headerValue({ 'webhook-signature': ['v1,a', 'v1,b'] }, 'webhook-signature')).toBe(
			'v1,a v1,b',
		);
		expect(headerValue({}, 'webhook-id')).toBeUndefined();
	});
});
