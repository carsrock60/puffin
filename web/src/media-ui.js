/* Shared DOM, artwork, card and media-URL helpers for Library, Listen & Watch. */

import {
  initialsOf,
  safeImageUrl,
  fileBlobForTrack,
} from './library-data.js';

export function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function hashString(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function svgIcon(doc, paths, { viewBox = '0 0 24 24', className = '' } = {}) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  const list = Array.isArray(paths) ? paths : [paths];
  list.forEach((definition) => {
    const [d, fill] = Array.isArray(definition) ? definition : [definition, 'none'];
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    if (fill !== 'none') path.setAttribute('fill', fill);
    svg.appendChild(path);
  });
  return svg;
}

export function populateArtwork(frame, name, imageUrl, options = {}) {
  if (!frame) return;
  const doc = frame.ownerDocument;
  const kind = options.kind === 'video' ? 'video' : 'audio';
  frame.textContent = '';
  frame.dataset.tone = String(hashString(name) % 5);
  frame.dataset.loaded = 'false';
  const monogram = el(doc, 'span', 'artwork-monogram', options.monogram || initialsOf(name, '?'));
  monogram.setAttribute('aria-hidden', 'true');
  frame.appendChild(monogram);
  if (options.glyph) frame.appendChild(options.glyph);
  const url = safeImageUrl(imageUrl);
  if (!url) {
    frame.dataset.artState = 'none';
    return;
  }
  frame.dataset.artState = 'loading';
  const img = doc.createElement('img');
  img.className = 'artwork-image';
  img.alt = '';
  img.setAttribute('loading', options.eager ? 'eager' : 'lazy');
  img.setAttribute('decoding', 'async');
  img.setAttribute('width', kind === 'video' ? '640' : '640');
  img.setAttribute('height', kind === 'video' ? '360' : '640');
  img.addEventListener('load', () => {
    frame.dataset.loaded = 'true';
    frame.dataset.artState = 'ready';
  });
  img.addEventListener('error', () => {
    img.remove();
    frame.dataset.loaded = 'false';
    frame.dataset.artState = 'none';
  });
  img.src = url;
  frame.appendChild(img);
}

export function createPlayGlyph(doc, { kind = 'audio', hidden = false } = {}) {
  const badge = el(doc, 'span', kind === 'video' ? 'media-card-play media-card-play-video' : 'media-card-play');
  badge.setAttribute('aria-hidden', 'true');
  const paths = kind === 'video'
    ? ['M4 6h16v12H4z', ['M10 9l5 3-5 3V9Z', 'currentColor']]
    : [['M8 5v14l11-7Z', 'currentColor']];
  badge.appendChild(svgIcon(doc, paths));
  if (hidden) badge.hidden = true;
  return badge;
}

export function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return '\u2014';
  const safe = Math.floor(value);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return '';
  const diff = Date.now() - value;
  if (diff < 60 * 1000) return 'Just now';
  if (diff < 60 * 60 * 1000) {
    const minutes = Math.max(1, Math.round(diff / 60000));
    return `${minutes} min ago`;
  }
  if (diff < 24 * 60 * 60 * 1000) {
    const hours = Math.max(1, Math.round(diff / 3600000));
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }
  const days = Math.round(diff / 86400000);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  try {
    return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (error) {
    return '';
  }
}

export function fireEvent(win, doc, name, detail) {
  try {
    let event;
    if (win && typeof win.CustomEvent === 'function') {
      event = new win.CustomEvent(name, { detail });
    } else if (doc && typeof doc.createEvent === 'function') {
      event = doc.createEvent('CustomEvent');
      event.initCustomEvent(name, false, false, detail);
    }
    if (event && doc) doc.dispatchEvent(event);
  } catch (error) {
    /* Events are best-effort in minimal DOMs. */
  }
}

export function createUrlCache(win) {
  const urls = new Map();
  const revoke = (url) => {
    try {
      if (url && win && win.URL && typeof win.URL.revokeObjectURL === 'function') win.URL.revokeObjectURL(url);
    } catch (error) { /* ignore */ }
  };
  return {
    urlFor(blob, key) {
      if (!blob) return '';
      const canonical = String(key || '');
      if (canonical && urls.has(canonical)) return urls.get(canonical);
      if (!win || !win.URL || typeof win.URL.createObjectURL !== 'function') return '';
      let url = '';
      try {
        url = win.URL.createObjectURL(blob);
      } catch (error) {
        url = '';
      }
      if (url && canonical) urls.set(canonical, url);
      return url;
    },
    revoke,
    revokeAll() {
      for (const url of urls.values()) revoke(url);
      urls.clear();
    },
    revokeKey(key) {
      const canonical = String(key || '');
      if (!urls.has(canonical)) return;
      revoke(urls.get(canonical));
      urls.delete(canonical);
    },
  };
}

/* Resolve a playable source URL for a track from either the record itself or
 * a stored File/Blob (object URL cached per track). */
export function resolveTrackUrl(track, filesMap, urlCache) {
  if (!track) return '';
  if (track.src) return track.src;
  const blob = fileBlobForTrack(track, filesMap);
  if (!blob) return '';
  if (urlCache) return urlCache.urlFor(blob, track.id);
  return '';
}

export function toPlayerTrack(track, filesMap, urlCache) {
  if (!track) return null;
  const raw = track.raw && typeof track.raw === 'object' ? track.raw : track;
  return {
    id: String(track.id || ''),
    title: String(track.title || 'Untitled'),
    artist: String(track.artist || 'Unknown artist'),
    album: String(track.album || ''),
    duration: Math.max(1, Number(track.duration) || 1),
    artwork: safeImageUrl(track.artwork),
    src: resolveTrackUrl(track, filesMap, urlCache),
    mediaType: track.isVideo ? 'video' : 'audio',
    fileId: String(track.fileId || raw.fileId || ''),
  };
}

export function createMediaCard(doc, options = {}) {
  const {
    mediaType = 'audio',
    title = 'Untitled',
    meta = '',
    secondary = '',
    artwork = '',
    ariaLabel = '',
    triggerData = {},
    progress = null,
    badge = '',
    carousel = false,
    extraClass = '',
  } = options;
  const article = el(doc, 'article', `media-card media-card-${mediaType}${carousel ? ' media-card-carousel' : ''}${extraClass ? ` ${extraClass}` : ''}`);
  if (carousel) article.dataset.carouselItem = '';

  const artButton = el(doc, 'button', 'artwork-frame media-card-art');
  artButton.type = 'button';
  artButton.dataset.carouselTrigger = '';
  artButton.setAttribute('aria-label', ariaLabel || `Play ${title}`);
  artButton.title = ariaLabel || `Play ${title}`;
  Object.entries(triggerData || {}).forEach(([key, value]) => {
    artButton.dataset[key] = String(value);
  });
  populateArtwork(artButton, title, artwork, {
    kind: mediaType,
    glyph: createPlayGlyph(doc, { kind: mediaType }),
  });
  if (mediaType === 'video') {
    const ratio = el(doc, 'span', 'media-thumb-ratio');
    ratio.setAttribute('aria-hidden', 'true');
    artButton.appendChild(ratio);
  }
  if (badge) {
    const tag = el(doc, 'span', 'media-card-badge', badge);
    artButton.appendChild(tag);
  }
  if (progress && mediaType === 'video') {
    const ratio = Math.max(0, Math.min(1, Number(progress.ratio) || 0));
    const bar = el(doc, 'span', 'media-progress');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', `${Math.round(ratio * 100)}% watched`);
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    const fill = el(doc, 'span', 'media-progress-fill');
    fill.style.setProperty('--media-progress', `${(ratio * 100).toFixed(1)}%`);
    bar.appendChild(fill);
    artButton.appendChild(bar);
  }

  const body = el(doc, 'div', 'media-card-body');
  const heading = el(doc, 'h3', 'media-card-title', title);
  heading.title = title;
  body.appendChild(heading);
  if (meta) body.appendChild(el(doc, 'p', 'media-card-meta', meta));
  if (secondary) body.appendChild(el(doc, 'p', 'media-card-secondary', secondary));

  article.appendChild(artButton);
  article.appendChild(body);
  return article;
}

export function createDynamicEmpty(doc, { title, copy, actionLabel, onAction, href, view }) {
  const wrap = el(doc, 'div', 'media-empty');
  wrap.hidden = true;
  const mark = el(doc, 'span', 'media-empty-mark');
  mark.setAttribute('aria-hidden', 'true');
  const heading = el(doc, 'h3', 'media-empty-title', title);
  const text = el(doc, 'p', 'media-empty-copy', copy);
  wrap.appendChild(mark);
  wrap.appendChild(heading);
  wrap.appendChild(text);
  if (actionLabel) {
    if (href) {
      const link = el(doc, 'a', 'secondary-button media-empty-action', actionLabel);
      link.href = href;
      if (view) link.dataset.view = view;
      wrap.appendChild(link);
    } else {
      const button = el(doc, 'button', 'secondary-button media-empty-action', actionLabel);
      button.type = 'button';
      button.addEventListener('click', () => {
        if (typeof onAction === 'function') onAction();
      });
      wrap.appendChild(button);
    }
  }
  return wrap;
}

export function playlistCountLabel(count) {
  return `${count} ${count === 1 ? 'track' : 'tracks'}`;
}
