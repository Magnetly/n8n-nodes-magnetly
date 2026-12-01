import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	IWebhookFunctions,
} from 'n8n-workflow';
import { apiRequest } from './requests';

export const CREDENTIAL_NAME = 'magnetlyApi';

type MagnetlyContext =
	| IExecuteFunctions
	| IHookFunctions
	| ILoadOptionsFunctions
	| IWebhookFunctions;

/** Calls the Magnetly public API with the node's credential (Bearer API key). */
export async function magnetlyApiRequest(
	this: MagnetlyContext,
	method: IHttpRequestMethods,
	path: string,
	options: { qs?: IDataObject; body?: IDataObject } = {},
): Promise<IDataObject> {
	const credentials = await this.getCredentials(CREDENTIAL_NAME);
	const request = apiRequest(credentials.baseUrl as string | undefined, method, path, options);
	return (await this.helpers.httpRequestWithAuthentication.call(
		this,
		CREDENTIAL_NAME,
		request,
	)) as IDataObject;
}

/** The workspace's tools, for the Tool dropdowns. */
export async function getTools(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const response = await magnetlyApiRequest.call(this, 'GET', '/tools');
	const tools = (response.data as IDataObject[] | undefined) ?? [];
	return tools.map((tool) => ({
		name: tool.published ? String(tool.name) : `${String(tool.name)} (not published)`,
		value: String(tool.id),
	}));
}
