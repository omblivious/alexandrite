import type { PostView } from 'lemmy-js-client';

// allow the consumer of PostLayout to perform actions on the post (from hotkeys)
export interface PostLayoutAPI {
	upvote: () => Promise<unknown>;
	downvote: () => Promise<unknown>;
	save: () => Promise<unknown>;
}

export function isValidUrl(url?: string): url is string {
	if (!url?.trim()) {
		return false;
	}
	try {
		// must start with http:// or https://
		if (!/^https?:\/\//.test(url)) {
			return false;
		}
		new URL(url);
		return true;
	} catch (e) {
		return false;
	}
}

export function hasImageExtension(url?: string) {
	if (!isValidUrl(url)) {
		return false;
	}

	try {
		const u = new URL(url);
		return /\.(png|jpg|jpeg|webp)$/.test(u.pathname);
	} catch (e) {
		return false;
	}
}

export function hasVideoExtension(url?: string) {
	if (!isValidUrl(url)) {
		return false;
	}

	try {
		const u = new URL(url);
		return /\.(mp4|webm)$/.test(u.pathname);
	} catch (e) {
		return false;
	}
}

export interface EmbeddableContent {
	// how the content is embedded: an iframe, a native <video>, or the bluesky
	// post-embed widget (which needs a handle -> DID resolution at render time)
	kind: 'iframe' | 'video' | 'bsky';
	// the iframe src (kind 'iframe') or media src (kind 'video')
	src?: string;
	// aspect ratio of the embed, e.g. '16 / 9'. if absent, `height` is used
	aspectRatio?: string;
	// fixed height for embeds with variable content height, e.g. '500px'
	height?: string;
	// provider name, for display/accessibility
	provider: string;
	// bluesky only: the post handle and rkey, resolved to a DID at render time
	handle?: string;
	rkey?: string;
}

// detect URLs from providers that offer a simple iframe embed, and return the
// embeddable src. similar in spirit to how RES expands links inline on old.reddit.
export function getEmbeddableContent(url?: string): EmbeddableContent | null {
	if (!isValidUrl(url)) {
		return null;
	}

	let u: URL;
	try {
		u = new URL(url);
	} catch (e) {
		return null;
	}

	const host = u.hostname.replace(/^www\./, '');

	// YouTube: watch, shorts, live, embed, and youtu.be short links
	if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
		const v = u.searchParams.get('v');
		const pathMatch = u.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
		const id = v || pathMatch?.[1];
		if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
			return {
				kind: 'iframe',
				src: `https://www.youtube-nocookie.com/embed/${id}`,
				aspectRatio: '16 / 9',
				provider: 'YouTube'
			};
		}
	} else if (host === 'youtu.be') {
		const id = u.pathname.slice(1).split('/')[0];
		if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
			return {
				kind: 'iframe',
				src: `https://www.youtube-nocookie.com/embed/${id}`,
				aspectRatio: '16 / 9',
				provider: 'YouTube'
			};
		}
	} else if (host === 'vimeo.com' || host === 'player.vimeo.com') {
		// vimeo.com/123456789 or vimeo.com/channels/staffpicks/123456789
		const id = u.pathname
			.split('/')
			.filter((p) => /^\d+$/.test(p))
			.pop();
		if (id) {
			return {
				kind: 'iframe',
				src: `https://player.vimeo.com/video/${id}`,
				aspectRatio: '16 / 9',
				provider: 'Vimeo'
			};
		}
	} else if (host === 'redgifs.com') {
		// redgifs.com/watch/<id> or redgifs.com/ifs/<id> -> iframe embed at /ifr/<id>
		// (?autoplay=0 is what RES uses so the frame doesn't auto-start audio)
		const pathMatch = u.pathname.match(/^\/(?:watch|ifs)\/([A-Za-z0-9]+)/);
		if (pathMatch) {
			return {
				kind: 'iframe',
				src: `https://redgifs.com/ifr/${pathMatch[1]}?autoplay=0`,
				aspectRatio: '16 / 9',
				provider: 'RedGifs'
			};
		}
	} else if (host === 'media.fedinsfw.app') {
		// fediverse media host: the url itself is the media file
		return {
			kind: 'video',
			src: url,
			provider: 'fedinsfw'
		};
	} else if (host === 'twitter.com' || host === 'mobile.twitter.com' || host === 'x.com' || host === 'mobile.x.com') {
		// twitter.com/<user>/status/<id>
		const pathMatch = u.pathname.match(/\/status\/(\d+)/);
		if (pathMatch) {
			return {
				kind: 'iframe',
				src: `https://platform.twitter.com/embed/Tweet.html?id=${pathMatch[1]}`,
				height: '500px',
				provider: 'Twitter'
			};
		}
	} else if (host === 'bsky.app') {
		// bsky.app/profile/<handle>/post/<rkey>
		const parts = u.pathname.split('/').filter(Boolean);
		// [profile, handle, post, rkey]
		if (parts.length === 4 && parts[0] === 'profile' && parts[2] === 'post') {
			return {
				kind: 'bsky',
				handle: decodeURIComponent(parts[1]),
				rkey: parts[3],
				provider: 'Bluesky'
			};
		}
	}

	return null;
}

export interface PostAssertions {
	imageSrc?: string;
	// existence of certain types of embedded content
	has: {
		image: boolean;
		body: boolean;
		embed: boolean;
		any: boolean;
	};
	is: {
		mine: boolean;
		externalLink: boolean;
	};
}

// Cross-post collapsing (github.com/sheodox/alexandrite/issues/86): Lemmy feed
// endpoints list every cross-post of a URL as its own PostView, which floods the
// feed when something is crossposted to many communities. Group by post.url and
// keep one view per URL — the oldest, like lemmy-ui — carrying the duplicates as
// `crossPosts` for the "Cross-posted to" section PostLayout already renders.
export interface CollapsedPostView {
	view: PostView;
	crossPosts: PostView[];
}

export function collapseCrossPosts(postViews: PostView[]): CollapsedPostView[] {
	const byUrl = new Map<string, CollapsedPostView>();
	const out: CollapsedPostView[] = [];

	for (const pv of postViews) {
		const url = pv.post.url;
		// text posts have no url and can't be crossposts of each other
		if (!url) {
			out.push({ view: pv, crossPosts: [] });
			continue;
		}

		const existing = byUrl.get(url);
		if (!existing) {
			const entry: CollapsedPostView = { view: pv, crossPosts: [] };
			byUrl.set(url, entry);
			out.push(entry);
			continue;
		}

		// lemmy-ui keeps the oldest post visible; if this duplicate is older it
		// takes over the slot and the previous one becomes a cross-post instead
		if (pv.post.published < existing.view.post.published) {
			existing.crossPosts.push(existing.view);
			existing.view = pv;
		} else {
			existing.crossPosts.push(pv);
		}
	}

	return out;
}

export function makePostAssertions(pv: PostView, myUserId?: number): PostAssertions {
	let imageSrc = pv.post.thumbnail_url;

	if (!imageSrc && hasImageExtension(pv.post.url)) {
		imageSrc = pv.post.url;
	}

	const hasParts = {
		image: !!imageSrc,
		body: !!pv.post.body?.trim(),
		embed: !!pv.post.embed_title
	};

	return {
		imageSrc,
		// assertions about embedded contents
		has: {
			...hasParts,
			// whether the post has any of the types of content that a post can contain
			any: Object.values(hasParts).some((has) => has)
		},
		is: {
			mine: pv.creator.id === myUserId,
			// if the `url` on a post points to a place we're not already showing. if it's an image on Lemmy and we
			// are just showing an image, don't show the link! but if it's hosted elsewhere with no thumbnail,
			// like some third party image host, or if the thumbnail is just the thumbnail for an article, the url
			// is still useful and we should show it
			externalLink: isValidUrl(pv.post.url) && (!hasImageExtension(pv.post.url) || !pv.post.thumbnail_url)
		}
	};
}
