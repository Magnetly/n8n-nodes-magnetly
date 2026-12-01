import { describe, expect, it } from 'vitest';
import {
	apiRequest,
	apiUrl,
	DEFAULT_BASE_URL,
	hookBody,
	leadsQuery,
	nextPageSize,
} from '../nodes/shared/requests';

describe('apiUrl', () => {
	it('joins the base URL and the path under /api/v1', () => {
		expect(apiUrl('https://v2.magnetly.co', '/leads')).toBe('https://v2.magnetly.co/api/v1/leads');
		expect(apiUrl('https://app.example.com///', 'me')).toBe('https://app.example.com/api/v1/me');
	});

	it('falls back to Magnetly when the base URL is empty', () => {
		expect(apiUrl('', '/me')).toBe(`${DEFAULT_BASE_URL}/api/v1/me`);
		expect(apiUrl(undefined, '/me')).toBe(`${DEFAULT_BASE_URL}/api/v1/me`);
	});
});

describe('apiRequest', () => {
	it('builds a JSON request with its query and body', () => {
		expect(
			apiRequest('https://v2.magnetly.co', 'POST', '/hooks', {
				body: { url: 'https://n8n.example.com/webhook/x', tool: null, app: 'n8n' },
			}),
		).toEqual({
			method: 'POST',
			url: 'https://v2.magnetly.co/api/v1/hooks',
			headers: { Accept: 'application/json' },
			json: true,
			body: { url: 'https://n8n.example.com/webhook/x', tool: null, app: 'n8n' },
		});
	});

	it('leaves out an empty query', () => {
		const request = apiRequest('https://v2.magnetly.co', 'GET', '/tools', { qs: {} });
		expect(request).not.toHaveProperty('qs');
		expect(request).not.toHaveProperty('body');
	});
});

describe('leadsQuery', () => {
	it('sends limit, tool and before when given', () => {
		expect(leadsQuery({ limit: 25, tool: 'tl_1', before: 'ses_9' })).toEqual({
			limit: 25,
			tool: 'tl_1',
			before: 'ses_9',
		});
		expect(leadsQuery({ limit: 10 })).toEqual({ limit: 10 });
	});

	it('keeps the limit within 1 to 100', () => {
		expect(leadsQuery({ limit: 500 }).limit).toBe(100);
		expect(leadsQuery({ limit: 0 }).limit).toBe(1);
		expect(leadsQuery({ limit: 2.7 }).limit).toBe(2);
	});
});

describe('hookBody', () => {
	it('subscribes the webhook as n8n, every tool by default', () => {
		expect(hookBody('https://n8n.example.com/webhook/abc')).toEqual({
			url: 'https://n8n.example.com/webhook/abc',
			tool: null,
			app: 'n8n',
		});
		expect(hookBody('https://n8n.example.com/webhook/abc', 'tl_1').tool).toBe('tl_1');
	});
});

describe('nextPageSize', () => {
	it('asks for full pages when returning all', () => {
		expect(nextPageSize(true, 0, 0)).toBe(100);
		expect(nextPageSize(true, 0, 1000)).toBe(100);
	});

	it('asks for what is left of the limit, then stops', () => {
		expect(nextPageSize(false, 250, 0)).toBe(100);
		expect(nextPageSize(false, 250, 200)).toBe(50);
		expect(nextPageSize(false, 250, 250)).toBe(0);
		expect(nextPageSize(false, 30, 0)).toBe(30);
	});
});
