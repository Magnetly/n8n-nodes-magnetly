import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MagnetlyApi implements ICredentialType {
	name = 'magnetlyApi';

	displayName = 'Magnetly API';

	icon: Icon = { light: 'file:magnetly.svg', dark: 'file:magnetly.dark.svg' };

	documentationUrl = 'https://www.npmjs.com/package/n8n-nodes-magnetly#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'mgk_…',
			description:
				'An API key of your Magnetly workspace, created in Workspace settings > Integrations > API keys. It starts with mgk_.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://v2.magnetly.co',
			description:
				'The address of your Magnetly app, without /api/v1. Change it only if Magnetly gave you another one.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}/api/v1',
			url: '/me',
			method: 'GET',
		},
	};
}
