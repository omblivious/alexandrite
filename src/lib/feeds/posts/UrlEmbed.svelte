<style>
	.embed-frame {
		position: relative;
		width: 100%;
		border: 1px solid var(--sx-gray-transparent);
		border-radius: 4px;
		overflow: hidden;
		background: var(--sx-gray-fade, #000);
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.video {
		display: block;
		width: 100%;
		max-height: 40rem;
		border: 1px solid var(--sx-gray-transparent);
		border-radius: 4px;
		background: #000;
	}
	.bsky-frame {
		display: block;
		width: 100%;
		max-width: 38rem;
		border: 0;
	}
</style>

{#if embed.kind === 'video' || redgifsVideoSrc}
	<video
		class="video"
		style={embed.kind === 'video' ? '' : frameStyle}
		src={redgifsVideoSrc || embed.src}
		controls
		loop={embed.provider === 'RedGifs'}
		preload="metadata"
		{...{ referrerpolicy: 'no-referrer' }}
	>
		<track kind="captions" />
	</video>
{:else if embed.kind === 'bsky'}
	<iframe
		class="bsky-frame"
		title="Bluesky embed"
		src={bskySrc}
		height={bskyHeight}
		scrolling="no"
		referrerpolicy="no-referrer-when-downgrade"
	></iframe>
{:else if embed.provider === 'RedGifs' && redgifsPending}
	<!-- gfycats lookup in flight; hold the aspect box so layout doesn't jump -->
	<div class="embed-frame" style={frameStyle}></div>
{:else}
	<div class="embed-frame" style={frameStyle}>
		<iframe
			title="{embed.provider} embed"
			src={embed.src}
			allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
			allowfullscreen
			loading="lazy"
			referrerpolicy="no-referrer-when-downgrade"
		></iframe>
	</div>
{/if}

<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import type { EmbeddableContent } from './post-utils';

	export let embed: EmbeddableContent;

	// Frame sizing. RedGifs follows RES's host module: fetch the real video
	// dimensions from api.redgifs.com/v1/gfycats/<id> and size the frame to
	// them (capped at 600px on the long edge); until/unless that resolves we
	// fall back to the fixed 16:9 ratio from post-utils.
	let frameStyle = embed.aspectRatio ? `aspect-ratio: ${embed.aspectRatio}` : `height: ${embed.height}`;
	// RedGifs fallback: the /ifr/ React app can fail inside the frame ("This
	// content is blocked..."), so once the gfycats lookup resolves we play the
	// direct silent mp4 from media.redgifs.com in a native <video> instead.
	// The video carries referrerpolicy="no-referrer": media.redgifs.com 403s on
	// cross-origin Referer (hotlink guard) and <video> always sends one.
	let redgifsVideoSrc = '';
	let redgifsPending = embed.provider === 'RedGifs';

	function sizeRedgifsFrame(w: number, h: number) {
		if (!w || !h) return;
		const maxSize = 600;
		let width = w;
		let height = h;
		if (height > width) {
			height = Math.min(height, maxSize);
			width = Math.round((w / h) * height);
		} else {
			width = Math.min(width, maxSize);
			height = Math.round((h / w) * width);
		}
		frameStyle = `width: ${width}px; max-width: 100%; aspect-ratio: ${w} / ${h};`;
	}

	// Bluesky embeds: the iframe src needs the author's DID, not their handle,
	// so resolve it via the public API. The embed iframe posts its rendered
	// height back to us (same protocol as embed.bsky.app's embed.js), so we
	// listen for that and size the frame accordingly.
	let bskySrc = '';
	let bskyHeight = 300;
	let embedId = '';

	function onBskyMessage(event: MessageEvent) {
		if (event.origin !== 'https://embed.bsky.app') {
			return;
		}
		const data = event.data as { id?: string; height?: number };
		if (data?.id && data.id === embedId && data.height) {
			bskyHeight = data.height;
		}
	}

	onMount(() => {
		if (embed.provider === 'RedGifs' && embed.kind === 'iframe') {
			const id = embed.src?.match(/\/ifr\/([A-Za-z0-9]+)/)?.[1];
			if (id) {
				fetch(`https://api.redgifs.com/v1/gfycats/${id}`)
					.then((r) => r.json())
					.then((j: { gfyItem?: { width?: number; height?: number; mobileUrl?: string; url?: string } }) => {
						sizeRedgifsFrame(j.gfyItem?.width ?? 0, j.gfyItem?.height ?? 0);
						// Play through the same-origin proxy: media.redgifs.com 403s
						// foreign Referers and <video> keeps sending one anyway.
						const direct = j.gfyItem?.mobileUrl || j.gfyItem?.url || '';
						redgifsVideoSrc = direct ? `/api/redgifs/video?url=${encodeURIComponent(direct)}` : '';
					})
					.catch(() => {
						/* lookup failed: fall back to the /ifr/ iframe */
					})
					.finally(() => {
						redgifsPending = false;
					});
			}
		}
		if (embed.kind !== 'bsky') {
			return;
		}
		embedId = String(Math.random()).slice(2);
		window.addEventListener('message', onBskyMessage);
		fetch(`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(embed.handle ?? '')}`)
			.then((r) => r.json())
			.then((j: { did?: string }) => {
				if (j.did) {
					bskySrc = `https://embed.bsky.app/embed/${j.did}/app.bsky.feed.post/${embed.rkey}?id=${embedId}`;
				}
			})
			.catch(() => {
				/* leave the frame empty if resolution fails */
			});
		return () => window.removeEventListener('message', onBskyMessage);
	});

	onDestroy(() => {
		window.removeEventListener('message', onBskyMessage);
	});
</script>