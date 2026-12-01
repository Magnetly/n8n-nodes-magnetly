import type { IDataObject, IHttpRequestMethods, IHttpRequestOptions } from 'n8n-workflow';

/** The address Magnetly runs at, used when the credential leaves it empty. */
export const DEFAULT_BASE_URL = 'https://v2.magnetly.co';

/** The most leads `GET /api/v1/leads` returns in one page. */
export const MAX_PAGE_SIZE = 100;

/** The address of a public API path, from the credential's base URL (trailing slashes ignored). */
export function apiUrl(baseUrl: string | undefined, path: string): string {
	const base = (baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
	return `${base}/api/v1${path.startsWith('/') ? path : `/${path}`}`;
}

/** A JSON request to the public API, ready for `httpRequestWithAuthentication`. */
export function apiRequest(
	baseUrl: string | undefined,
	method: IHttpRequestMethods,
	path: string,
	options: { qs?: IDataObject; body?: IDataObject } = {},
): IHttpRequestOptions {
	const request: IHttpRequestOptions = {
		method,
		url: apiUrl(baseUrl, path),
		headers: { Accept: 'application/json' },
		json: true,
	};
	if (options.qs && Object.keys(options.qs).length > 0) request.qs = options.qs;
	if (options.body) request.body = options.body;
	return request;
}

/** The query of one page of `GET /api/v1/leads`. */
export function leadsQuery(page: { limit: number; tool?: string; before?: string }): IDataObject {
	const limit = Math.min(Math.max(Math.trunc(page.limit), 1), MAX_PAGE_SIZE);
	const qs: IDataObject = { limit };
	if (page.tool) qs.tool = page.tool;
	if (page.before) qs.before = page.before;
	return qs;
}

/** The body of `POST /api/v1/hooks` for this workflow's webhook. */
export function hookBody(webhookUrl: string, tool?: string): IDataObject {
	return { url: webhookUrl, tool: tool ? tool : null, app: 'n8n' };
}

/** How many leads the next page should ask for, or 0 when the wanted number is reached. */
export function nextPageSize(returnAll: boolean, limit: number, collected: number): number {
	if (returnAll) return MAX_PAGE_SIZE;
	return Math.max(0, Math.min(MAX_PAGE_SIZE, limit - collected));
}
