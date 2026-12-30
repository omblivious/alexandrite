import type { RequestHandler } from './$types';

// Same-origin proxy for RedGifs media. media.redgifs.com 403s any request
// carrying a foreign Referer (hotlink guard on CDN77), and browser media
// elements are unreliable about suppressing it, so stream the mp4 through
// here: server-side fetch sends no Referer at all.
const ALLOWED_PREFIX = 'https://media.redgifs.com/';

export const GET: RequestHandler = async ({ url, request }) => {
	const target = url.searchParams.get('url') ?? '';
	if (!target.startsWith(ALLOWED_PREFIX)) {
		return new Response('bad url', { status: 400 });
	}
	const range = request.headers.get('range');
	const res = await fetch(target, {
		headers: range ? { range } : {},
	});
	const headers: Record<string, string> = {
		'content-type': res.headers.get('content-type') ?? 'video/mp4',
		'accept-ranges': 'bytes',
		'cache-control': 'public, max-age=86400',
	};
	const contentRange = res.headers.get('content-range');
	if (contentRange) headers['content-range'] = contentRange;
	return new Response(res.body, { status: res.status, headers });
};