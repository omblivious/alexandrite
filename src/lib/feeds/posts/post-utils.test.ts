import { describe, it, expect } from 'vitest';
import type { PostView } from 'lemmy-js-client';
import { getEmbeddableContent, collapseCrossPosts } from './post-utils';

describe('getEmbeddableContent', () => {
	it('detects youtube watch urls', () => {
		const e = getEmbeddableContent('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		expect(e).not.toBeNull();
		expect(e?.kind).toBe('iframe');
		expect(e?.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
		expect(e?.provider).toBe('YouTube');
	});

	it('detects youtube shorts urls', () => {
		const e = getEmbeddableContent('https://www.youtube.com/shorts/dQw4w9WgXcQ');
		expect(e?.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
	});

	it('detects youtube live urls', () => {
		const e = getEmbeddableContent('https://www.youtube.com/live/dQw4w9WgXcQ');
		expect(e?.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
	});

	it('detects youtu.be short urls', () => {
		const e = getEmbeddableContent('https://youtu.be/dQw4w9WgXcQ');
		expect(e?.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
	});

	it('ignores youtube urls without a valid video id', () => {
		expect(getEmbeddableContent('https://www.youtube.com/watch?v=tooshort')).toBeNull();
		expect(getEmbeddableContent('https://www.youtube.com/feed/subscriptions')).toBeNull();
		expect(getEmbeddableContent('https://youtu.be/')).toBeNull();
	});

	it('detects vimeo urls', () => {
		const e = getEmbeddableContent('https://vimeo.com/123456789');
		expect(e?.src).toBe('https://player.vimeo.com/video/123456789');
		expect(e?.provider).toBe('Vimeo');
	});

	it('detects vimeo channel urls', () => {
		const e = getEmbeddableContent('https://vimeo.com/channels/staffpicks/123456789');
		expect(e?.src).toBe('https://player.vimeo.com/video/123456789');
	});

	it('detects redgifs urls', () => {
		const e = getEmbeddableContent('https://www.redgifs.com/watch/ampleTidyGrassspider');
		expect(e?.kind).toBe('iframe');
		expect(e?.src).toBe('https://redgifs.com/ifr/ampleTidyGrassspider?autoplay=0');
		expect(e?.provider).toBe('RedGifs');
	});

	it('detects fedinsfw media urls as native video', () => {
		const e = getEmbeddableContent('https://media.fedinsfw.app/media/abc123.mp4');
		expect(e?.kind).toBe('video');
		expect(e?.src).toBe('https://media.fedinsfw.app/media/abc123.mp4');
	});

	it('detects twitter status urls', () => {
		const e = getEmbeddableContent('https://twitter.com/user/status/1234567890123456789');
		expect(e?.kind).toBe('iframe');
		expect(e?.src).toBe('https://platform.twitter.com/embed/Tweet.html?id=1234567890123456789');
		expect(e?.provider).toBe('Twitter');
	});

	it('detects x.com status urls', () => {
		const e = getEmbeddableContent('https://x.com/user/status/1234567890123456789?s=20');
		expect(e?.src).toBe('https://platform.twitter.com/embed/Tweet.html?id=1234567890123456789');
	});

	it('detects bluesky post urls', () => {
		const e = getEmbeddableContent('https://bsky.app/profile/trungles.com/post/3n5j4wsbv622a');
		expect(e?.kind).toBe('bsky');
		expect(e?.handle).toBe('trungles.com');
		expect(e?.rkey).toBe('3n5j4wsbv622a');
		expect(e?.provider).toBe('Bluesky');
	});

	it('ignores bluesky urls that are not posts', () => {
		expect(getEmbeddableContent('https://bsky.app/profile/trungles.com')).toBeNull();
		expect(getEmbeddableContent('https://bsky.app/feed')).toBeNull();
	});

	it('returns null for non-embeddable urls', () => {
		expect(getEmbeddableContent('https://lemmy.world/post/53856981')).toBeNull();
		expect(getEmbeddableContent('https://example.com/video.mp4')).toBeNull();
		expect(getEmbeddableContent(undefined)).toBeNull();
		expect(getEmbeddableContent('not a url')).toBeNull();
	});
});

describe('collapseCrossPosts', () => {
	const mk = (id: number, url: string | null, published: string) =>
		({ post: { id, url, published } }) as unknown as PostView;

	it('groups same-url posts and keeps the oldest as the visible one', () => {
		const a = mk(1, 'https://x.example/a', '2023-01-02T00:00:00Z');
		const b = mk(2, 'https://x.example/a', '2023-01-01T00:00:00Z');
		const out = collapseCrossPosts([a, b]);
		expect(out).toHaveLength(1);
		expect(out[0].crossPosts).toHaveLength(1);
		// oldest wins the slot, per lemmy-ui
		expect(out[0].view.post.id).toBe(2);
		expect(out[0].crossPosts[0].post.id).toBe(1);
	});

	it('keeps the first occurrence when it is already the oldest', () => {
		const a = mk(1, 'https://x.example/a', '2023-01-01T00:00:00Z');
		const b = mk(2, 'https://x.example/a', '2023-01-02T00:00:00Z');
		const out = collapseCrossPosts([a, b]);
		expect(out).toHaveLength(1);
		expect(out[0].view.post.id).toBe(1);
		expect(out[0].crossPosts[0].post.id).toBe(2);
	});

	it('leaves text posts and unique urls alone', () => {
		const a = mk(1, null, '2023-01-01T00:00:00Z');
		const b = mk(2, 'https://x.example/b', '2023-01-01T00:00:00Z');
		const out = collapseCrossPosts([a, b]);
		expect(out).toHaveLength(2);
		expect(out.every((o) => o.crossPosts.length === 0)).toBe(true);
	});

	it('collapses more than two duplicates of one url', () => {
		const out = collapseCrossPosts([
			mk(1, 'https://x.example/c', '2023-01-03T00:00:00Z'),
			mk(2, 'https://x.example/c', '2023-01-04T00:00:00Z'),
			mk(3, 'https://x.example/c', '2023-01-05T00:00:00Z')
		]);
		expect(out).toHaveLength(1);
		expect(out[0].view.post.id).toBe(1);
		expect(out[0].crossPosts.map((p) => p.post.id)).toEqual([2, 3]);
	});
});
