// See https://kit.svelte.dev/docs/types#app

import type { LemmyHttp } from 'lemmy-js-client';

export interface Settings {
	username: string;
	instance: string;
	instanceUrl: string; // instance url with https protocol
}

// for information about these interfaces
declare global {
	namespace App {
		interface Error {
			lemmyError?: string;
		}
		interface Locals {
			// lemmy server instance URL
			settings: Settings;
			jwt: string;
			client: LemmyHttp;
		}
		// interface PageData {}
		// interface Platform {}
	}
	declare const __ALEXANDRITE_VERSION__: string;
}
declare const __ALEXANDRITE_VERSION__: string;

// The @omblivious/sheodox-ui fork is consumed as TypeScript source, so its
// internal .svelte imports need an ambient declaration for tsc/svelte-check.
declare module '*.svelte' {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const component: any;
	export default component;
}

export {};
