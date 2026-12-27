'use strict';
if (!Object.hasOwn)
    Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
if (!window.queueMicrotask)
    window.queueMicrotask = f => Promise.resolve().then(f);
if (!Element.prototype.replaceChildren)
    Element.prototype.replaceChildren = function (...nodes) { this.textContent = ''; this.append(...nodes); };
const Lite = (() => {
    const pending = new Map(), events = new EventTarget();
    let seq = 0, port, init;
    const ready = new Promise(r => init = r);
    function emit(name, data) { events.dispatchEvent(new CustomEvent(name, { detail: data })); }
    function on(name, fn) { events.addEventListener(name, e => fn(e.detail)); }
    window.addEventListener('message', e => {
        var _a;
        if (port || e.data !== 'lt-init' || !((_a = e.ports) === null || _a === void 0 ? void 0 : _a.length))
            return;
        port = e.ports[0];
        port.onmessage = msg => {
            const data = JSON.parse(msg.data);
            if (data.event) {
                emit(data.event, data.value);
                return;
            }
            const task = pending.get(data.id);
            if (!task)
                return;
            clearTimeout(task.timer);
            pending.delete(data.id);
            task.done(data.value);
        };
        init();
    });
    async function ask(op, body = {}, limit = 16000) {
        await ready;
        return new Promise(done => {
            const id = ++seq;
            const timer = setTimeout(() => { pending.delete(id); done(null); }, limit);
            pending.set(id, { done, timer });
            port.postMessage(JSON.stringify({ id, op, body }));
        });
    }
    async function send(op, body = {}) { await ready; port.postMessage(JSON.stringify({ op, body })); }
    let dirty = {}, timer;
    function flush() {
        if (timer)
            clearTimeout(timer);
        timer = 0;
        const patch = dirty;
        dirty = {};
        if (Object.keys(patch).length)
            send('save', patch);
    }
    function save(patch) {
        Object.assign(dirty, patch);
        if (!timer)
            timer = setTimeout(flush, 75);
        return Promise.resolve();
    }
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden)
        flush(); });
    let session = null;
    class Stream extends EventTarget {
        constructor(t, ms, paused, seconds) {
            super();
            this.id = t.id;
            this.title = t.title;
            this.at = ms / 1000;
            this.duration = seconds;
            this.paused = paused;
            this.ended = false;
            this.readyState = 0;
            this.key = ++seq;
        }
        get currentTime() { return this.at; }
        set currentTime(sec) { this.at = sec; send('control', { key: this.key, action: 'seek', sec }); }
        play() { this.paused = false; this.ended = false; this.error = null; return send('control', { key: this.key, action: 'play' }); }
        pause() { this.paused = true; send('control', { key: this.key, action: 'pause' }); }
    }
    function stop() { if (session) {
        session = null;
        send('stopWeb');
    } }
    function watch(t, ms, paused, seconds, video, quality) {
        session = new Stream(t, ms, paused, seconds);
        session.nativeVideo = video;
        send('watch', { video, quality, key: session.key, id: t.id, ms, paused, title: t.title, author: t.author, duration: Math.round(seconds * 1000) });
    }
    on('media', s => {
        if (!session || s.key !== session.key)
            return;
        const ended = !session.ended && s.ended;
        Object.assign(session, s);
        if (ended)
            session.dispatchEvent(new Event('ended'));
        emit('update');
    });
    return { ask, send, on, save, watch, stop, get stream() { return session; }, account: null, online: true };
})();
const browser = {
    storage: { local: { get: async () => await Lite.ask('restore') || {}, set: Lite.save } },
    runtime: {
        getURL: name => name,
        sendNativeMessage: (_, msg) => msg.startsWith('audio:') ? Lite.ask('audio', JSON.parse(msg.slice(6)), 3500) : Lite.send(msg),
        sendMessage: q => Lite.ask('read', q, 21000),
        getManifest: () => ({ version: '0.9.5' })
    }
};
;
'use strict';
const LT = (() => {
    const vid = s => typeof s === 'string' && /^[\w-]{11}$/.test(s);
    const lid = s => typeof s === 'string' && /^[\w-]{2,120}$/.test(s) && !(s in Object.prototype);
    const domains = ['youtu.be', 'youtube.com', 'www.youtube.com', 'music.youtube.com', 'm.youtube.com'];
    const handle = s => /^@[\p{L}\p{N}\p{M}_.-]{1,80}$/u.test(s);
    function link(raw) {
        var _a;
        const text = String(raw || '').trim().replace(/[\u200b-\u200d\ufeff]/g, '').replace(/&amp;/gi, '&');
        if (handle(text))
            return { kind: 'channel', key: text };
        if (lid(text) && /^(?:(?:PL|OLAK5uy_|RD|UU|FL|UULF)[\w-]{8,110}|WL|LL)$/.test(text))
            return { kind: 'playlist', key: text };
        const part = (_a = text.match(/(?:^|[\s<("])((?:https?:\/\/)?(?:(?:(?:www|music|m)\.)?youtube\.com|youtu\.be)\/[^\s<>"']+)/i)) === null || _a === void 0 ? void 0 : _a[1];
        if (!part)
            return;
        try {
            const url = new URL((/^https?:/i.test(part) ? part : 'https://' + part).replace(/[),.;!>\]]+$/, ''));
            if (!domains.includes(url.hostname) || url.username || url.password)
                return;
            const path = url.pathname.split('/').filter(Boolean);
            const list = url.searchParams.get('list');
            const id = url.hostname === 'youtu.be' ? path[0] : ['shorts', 'live', 'embed'].includes(path[0]) ? path[1] : url.searchParams.get('v');
            if (lid(list))
                return { kind: 'playlist', key: list, seed: vid(id) ? id : '' };
            if (vid(id))
                return { kind: 'video', key: id };
            const who = decodeURIComponent(path[0] || '');
            if (handle(who))
                return { kind: 'channel', key: who };
        }
        catch (_b) { }
    }
    function path(kind, key, seed) {
        if (kind === 'library')
            return '/feed/playlists';
        if (kind === 'playlist' && lid(key)) {
            if (key.startsWith('RD') && vid(seed))
                return '/watch?v=' + seed + '&list=' + key;
            return '/playlist?list=' + key;
        }
        if (kind === 'channel' && handle(key))
            return '/' + encodeURIComponent(key).replace('%40', '@') + '/playlists';
        if (kind === 'search' && key.trim())
            return '/results?search_query=' + encodeURIComponent(key.trim().slice(0, 180));
        throw Error('Liên kết không hợp lệ');
    }
    function literal(s, start) {
        var _a;
        let out = '', from = start + 1;
        for (let i = from; i < s.length; i++) {
            if (s[i] === s[start])
                return out + s.slice(from, i);
            if (s[i] !== '\\')
                continue;
            out += s.slice(from, i);
            const c = s[++i], n = c === 'x' ? 2 : c === 'u' ? 4 : 0;
            if (n) {
                const h = s.slice(i + 1, i + 1 + n);
                if (!/^[\da-f]+$/i.test(h) || h.length !== n)
                    throw Error('escape');
                out += String.fromCharCode(parseInt(h, 16));
                i += n;
            }
            else
                out += ((_a = { n: '\n', r: '\r', t: '\t', f: '\f', b: '\b' }[c]) !== null && _a !== void 0 ? _a : c);
            from = i + 1;
        }
        throw Error('literal');
    }
    function initial(html) {
        const re = /(?:\bytInitialData\b|window\[\s*["']ytInitialData["']\s*\]|["']ytInitialData["'])\s*(?:=|:)\s*(?:JSON\.parse\(\s*)?(?=[{"'])/g;
        let match;
        while ((match = re.exec(html))) {
            const start = re.lastIndex;
            try {
                if (html[start] !== '{')
                    return JSON.parse(literal(html, start));
                let depth = 0, quoted = false;
                for (let i = start; i < html.length; i++) {
                    const c = html[i];
                    if (quoted && c === '\\') {
                        i++;
                        continue;
                    }
                    if (c === '"')
                        quoted = !quoted;
                    if (quoted)
                        continue;
                    if (c === '{')
                        depth++;
                    if (c === '}' && !--depth)
                        return JSON.parse(html.slice(start, i + 1));
                }
            }
            catch (_a) { }
        }
        throw Error('Không đọc được dữ liệu trang.');
    }
    const label = x => String((x === null || x === void 0 ? void 0 : x.simpleText) || (x === null || x === void 0 ? void 0 : x.content) || (Array.isArray(x === null || x === void 0 ? void 0 : x.runs) && x.runs.map(r => r === null || r === void 0 ? void 0 : r.text).join('')) || (typeof x === 'string' ? x : '') || '').trim().slice(0, 190);
    const lists = kind => kind === 'channel' || kind === 'library';
    function parse(data, kind) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p;
        const rows = [], seen = new Set(), wantList = lists(kind);
        let more = false;
        function add(id, title, author, list, duration) {
            if (!title || seen.has(id) || !(list ? lid(id) : vid(id)) || wantList !== list)
                return;
            seen.add(id);
            rows.push({ id, title, author, list, ...(/^\d{1,3}(:\d{2}){1,2}$/.test(duration) ? { duration } : {}) });
        }
        function walk(o) {
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1;
            if (!o || typeof o !== 'object' || o.adSlotRenderer || o.promotedSparklesWebRenderer)
                return;
            const video = o.videoRenderer || o.playlistVideoRenderer || o.compactVideoRenderer || o.videoWithContextRenderer || o.playlistPanelVideoRenderer || o.gridVideoRenderer || o.videoCardRenderer;
            const pl = o.playlistRenderer || o.gridPlaylistRenderer || o.compactPlaylistRenderer || o.playlistCardRenderer;
            if (video) {
                if (video.isPlayable !== false)
                    add(video.videoId || ((_b = (_a = video.navigationEndpoint) === null || _a === void 0 ? void 0 : _a.watchEndpoint) === null || _b === void 0 ? void 0 : _b.videoId), label(video.title || video.headline), label(video.shortBylineText || video.ownerText || video.longBylineText || video.channelName), false, label(video.lengthText || ((_d = (_c = video.thumbnailOverlays) === null || _c === void 0 ? void 0 : _c.find(t => t.thumbnailOverlayTimeStatusRenderer)) === null || _d === void 0 ? void 0 : _d.thumbnailOverlayTimeStatusRenderer.text)));
                return;
            }
            if (pl) {
                add(pl.playlistId, label(pl.title), label(pl.shortBylineText), true);
                return;
            }
            const mv = o.lockupViewModel || o.listItemViewModel;
            if (mv) {
                const meta = ((_e = mv.metadata) === null || _e === void 0 ? void 0 : _e.lockupMetadataViewModel) || mv.metadata;
                const command = ((_h = (_g = (_f = mv.rendererContext) === null || _f === void 0 ? void 0 : _f.commandContext) === null || _g === void 0 ? void 0 : _g.onTap) === null || _h === void 0 ? void 0 : _h.innertubeCommand) || ((_j = mv.onTap) === null || _j === void 0 ? void 0 : _j.innertubeCommand);
                const browse = (_k = command === null || command === void 0 ? void 0 : command.browseEndpoint) === null || _k === void 0 ? void 0 : _k.browseId;
                const isList = String(mv.contentType).includes('PLAYLIST') || !!(browse === null || browse === void 0 ? void 0 : browse.startsWith('VL'));
                const id = isList ? ((browse === null || browse === void 0 ? void 0 : browse.startsWith('VL')) ? browse.slice(2) : mv.contentId || ((_l = command === null || command === void 0 ? void 0 : command.watchEndpoint) === null || _l === void 0 ? void 0 : _l.playlistId)) : ((_m = command === null || command === void 0 ? void 0 : command.watchEndpoint) === null || _m === void 0 ? void 0 : _m.videoId) || mv.contentId;
                add(id, label((meta === null || meta === void 0 ? void 0 : meta.title) || mv.title || mv.headline), label(((_t = (_s = (_r = (_q = (_p = (_o = meta === null || meta === void 0 ? void 0 : meta.metadata) === null || _o === void 0 ? void 0 : _o.contentMetadataViewModel) === null || _p === void 0 ? void 0 : _p.metadataRows) === null || _q === void 0 ? void 0 : _q[0]) === null || _r === void 0 ? void 0 : _r.metadataParts) === null || _s === void 0 ? void 0 : _s[0]) === null || _t === void 0 ? void 0 : _t.text) || mv.subtitle), isList, label((_1 = (_0 = (_z = (_y = (_x = (_w = (_v = (_u = mv.contentImage) === null || _u === void 0 ? void 0 : _u.thumbnailViewModel) === null || _v === void 0 ? void 0 : _v.overlays) === null || _w === void 0 ? void 0 : _w.find(t => t.thumbnailOverlayBadgeViewModel)) === null || _x === void 0 ? void 0 : _x.thumbnailOverlayBadgeViewModel) === null || _y === void 0 ? void 0 : _y.thumbnailBadges) === null || _z === void 0 ? void 0 : _z[0]) === null || _0 === void 0 ? void 0 : _0.thumbnailBadgeViewModel) === null || _1 === void 0 ? void 0 : _1.text));
                return;
            }
            if (o.continuationItemRenderer)
                more = true;
            for (const item of Object.values(o))
                walk(item);
        }
        const body = data.contents || ((_a = data.response) === null || _a === void 0 ? void 0 : _a.contents) || data;
        walk(kind === 'playlist' && ((_b = body.twoColumnWatchNextResults) === null || _b === void 0 ? void 0 : _b.playlist) ? body.twoColumnWatchNextResults.playlist : body);
        const title = label(((_d = (_c = data.metadata) === null || _c === void 0 ? void 0 : _c.playlistMetadataRenderer) === null || _d === void 0 ? void 0 : _d.title) || ((_f = (_e = data.header) === null || _e === void 0 ? void 0 : _e.playlistHeaderRenderer) === null || _f === void 0 ? void 0 : _f.title) || ((_h = (_g = data.header) === null || _g === void 0 ? void 0 : _g.pageHeaderRenderer) === null || _h === void 0 ? void 0 : _h.pageTitle) || ((_p = (_o = (_m = (_l = (_k = (_j = data.header) === null || _j === void 0 ? void 0 : _j.pageHeaderRenderer) === null || _k === void 0 ? void 0 : _k.content) === null || _l === void 0 ? void 0 : _l.pageHeaderViewModel) === null || _m === void 0 ? void 0 : _m.title) === null || _o === void 0 ? void 0 : _o.dynamicTextViewModel) === null || _p === void 0 ? void 0 : _p.text));
        return { title, rows, more };
    }
    function anchors(doc, kind) {
        var _a, _b, _c, _d, _e, _f;
        const rows = [], seen = new Set(), wantList = lists(kind);
        const items = doc.querySelectorAll('a[href*="/watch?"],a[href*="/playlist?"],a[href*="/shorts/"],a[href*="/live/"]');
        for (const a of items) {
            let u;
            try {
                u = new URL(a.getAttribute('href'), 'https://m.youtube.com/');
            }
            catch (_g) {
                continue;
            }
            if (!domains.includes(u.hostname))
                continue;
            const id = wantList ? u.searchParams.get('list') : u.searchParams.get('v') || ((_a = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)) === null || _a === void 0 ? void 0 : _a[1]);
            if (!(wantList ? lid(id) : vid(id)) || seen.has(id))
                continue;
            const box = a.closest('ytm-playlist-video-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-playlist-panel-video-renderer,ytm-compact-playlist-renderer,yt-lockup-view-model,ytd-video-renderer,ytd-playlist-video-renderer,ytd-grid-playlist-renderer,ytd-compact-video-renderer') || a;
            const text = ((_b = box.querySelector('#video-title,h3,h4,.media-item-headline,.compact-media-item-headline,.yt-lockup-metadata-view-model__title')) === null || _b === void 0 ? void 0 : _b.textContent) || a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent || ((_c = box.querySelector('img')) === null || _c === void 0 ? void 0 : _c.alt);
            const title = label(text === null || text === void 0 ? void 0 : text.replace(/\s+/g, ' '));
            if (!title || /^[\d:]+$/.test(title))
                continue;
            seen.add(id);
            rows.push({ id, title, author: label((_d = box.querySelector('#channel-name,.media-item-byline,ytm-badge-and-byline-renderer')) === null || _d === void 0 ? void 0 : _d.textContent), list: wantList });
            if (rows.length >= 150)
                break;
        }
        return { rows, title: label(((_e = doc.querySelector('meta[property="og:title"]')) === null || _e === void 0 ? void 0 : _e.content) || ((_f = doc.title) === null || _f === void 0 ? void 0 : _f.replace(/ - YouTube$/, ''))), more: rows.length >= 100 };
    }
    function htmlResult(html, kind) {
        let result;
        try {
            result = parse(initial(html), kind);
        }
        catch (_a) { }
        if (!(result === null || result === void 0 ? void 0 : result.rows.length) && typeof DOMParser !== 'undefined' && html.includes('<a ')) {
            result = anchors(new DOMParser().parseFromString(html, 'text/html'), kind);
        }
        return result || { rows: [] };
    }
    return { link, vid, lid, path, initial, parse, anchors, htmlResult };
})();
'use strict';
const Page = (() => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    function session(doc) {
        if (doc.querySelector('#avatar-btn img, ytd-topbar-menu-button-renderer #avatar-btn, ytm-topbar-menu-button-renderer img[src*="yt3."], ytm-pivot-bar-item-renderer[tab-identifier="FElibrary"] img[src*="yt3."], ytm-mobile-topbar-renderer img[src*="yt3."], ytm-account-item-renderer .account-photo'))
            return true;
        if (doc.querySelector('ytd-masthead a[href*="/signin"],ytm-mobile-topbar-renderer a[href*="/signin"],#masthead a[href*="/signin"]'))
            return false;
        for (const script of doc.querySelectorAll('script:not([src])')) {
            const text = script.textContent;
            const flag = text.match(/["']LOGGED_IN["']\s*:\s*(true|false)/);
            if (flag)
                return flag[1] === 'true';
        }
        return null;
    }
    function media(doc) {
        return doc.querySelector('#movie_player video.html5-main-video,#movie_player video:not(.html5-ad-video)') ||
            doc.querySelector('#player-container-id video,ytm-player video,video.html5-main-video') ||
            Array.from(doc.querySelectorAll('video')).find(v => !v.closest('ytm-reel-item-renderer,ytm-video-preview,ytd-video-preview,#inline-preview-player'));
    }
    async function rendered(kind, valid) {
        let best, stable = 0;
        for (let attempt = 0; attempt < 32 && valid(); attempt++) {
            if (document.readyState !== 'loading') {
                const result = LT.anchors(document, kind);
                if (result.rows.length) {
                    if (best && result.rows.length === best.rows.length)
                        stable++;
                    else
                        stable = 0;
                    if (!best || result.rows.length >= best.rows.length)
                        best = result;
                    if (stable >= 2)
                        return best;
                }
                if (attempt === 0 || attempt === 6) {
                    for (const script of document.querySelectorAll('script:not([src])')) {
                        const html = script.textContent;
                        if (!html.includes('ytInitialData'))
                            continue;
                        const parsed = LT.htmlResult(html, kind);
                        if (parsed.rows.length)
                            return parsed;
                    }
                }
            }
            await wait(300);
        }
        return best || { rows: [], error: 'Trang YouTube chưa trả về nội dung đọc được. Kiểm tra quyền xem hoặc mở trang gốc.' };
    }
    function videoId() {
        var _a;
        const u = new URL(location.href);
        const key = u.searchParams.get('v') || ((_a = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)) === null || _a === void 0 ? void 0 : _a[1]);
        return LT.vid(key) ? key : null;
    }
    function fallbackId(track) {
        if (!track)
            return null;
        for (const key of [track.id, track.videoId, track.url, track.href]) {
            if (LT.vid(key))
                return key;
            if (typeof key === 'string') {
                const parsed = LT.link(key);
                if ((parsed === null || parsed === void 0 ? void 0 : parsed.kind) === 'video')
                    return parsed.key;
                if (parsed === null || parsed === void 0 ? void 0 : parsed.seed)
                    return parsed.seed;
            }
        }
        return null;
    }
    return { session, media, rendered, videoId, fallbackId };
})();
;
'use strict';
function createStage(root, $, wide) {
    let enabled = false, large = false, box = '';
    const cover = $('cover');
    let defer = 0, pending = 0, previousMode = '', lastSize = '';
    function resizing() {
        defer = Date.now() + 130;
        clearTimeout(pending);
        pending = setTimeout(sync, 140);
    }
    function sync() {
        const stream = Lite.stream;
        const button = $('qual');
        button.hidden = !(enabled && stream);
        const level = (stream === null || stream === void 0 ? void 0 : stream.level) || '';
        button.disabled = !(stream === null || stream === void 0 ? void 0 : stream.nativeVideo) || !level || level === 'Auto';
        const display = level || ((stream === null || stream === void 0 ? void 0 : stream.nativeVideo) ? '…' : 'Auto');
        if (button.firstChild.textContent !== display) {
            button.firstChild.textContent = display;
            button.setAttribute('aria-label', 'Chất lượng video ' + display);
        }
        const visible = !!(enabled && stream && (wide.matches || !root.classList.contains('open')));
        if (!visible)
            large = false;
        root.classList.toggle('screen', visible);
        root.classList.toggle('large', large);
        const mode = String(visible) + '/' + large;
        const size = innerWidth + 'x' + innerHeight;
        if (visible && mode === previousMode) {
            if (size !== lastSize && defer === 0)
                resizing();
            lastSize = size;
            if (Date.now() < defer)
                return;
            defer = 0;
        }
        else {
            clearTimeout(pending);
            defer = 0;
        }
        previousMode = mode;
        lastSize = size;
        const rect = cover.getBoundingClientRect(), p = $('player').getBoundingClientRect();
        const state = { visible, large, w: innerWidth, h: innerHeight, x: rect.x, y: rect.y, width: rect.width, height: rect.height,
            top: large ? 0 : p.top, bottom: large ? innerHeight : p.bottom };
        const key = JSON.stringify(state);
        if (box !== key) {
            box = key;
            Lite.send('box', state);
        }
    }
    function zoom(on) { large = !!(on && enabled); sync(); cover.setAttribute('aria-label', large ? 'Điều khiển video' : enabled ? 'Phóng to video' : 'Ảnh bìa'); }
    function set(on) {
        const keep = large && enabled && on;
        enabled = !!on;
        $('video').setAttribute('aria-pressed', String(enabled));
        $('video').innerHTML = icon(enabled ? 'headset' : 'video') + (enabled ? 'Chỉ nghe' : 'Video');
        zoom(keep);
    }
    $('qual').onclick = () => {
        var _a;
        if (!enabled || !((_a = Lite.stream) === null || _a === void 0 ? void 0 : _a.nativeVideo) || $('qual').disabled)
            return;
        Lite.send('quality', { key: Lite.stream.key });
    };
    Lite.on('quality', q => {
        if (!Lite.stream || Lite.stream.key !== q.key)
            return;
        Lite.stream.level = q.level;
        sync();
    });
    new ResizeObserver(sync).observe(cover);
    $('player').addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', resizing);
    Lite.on('zoom', value => zoom(value === true));
    return { get enabled() { return enabled; }, get large() { return large; }, sync, set, expand: () => zoom(!large) };
}
;
'use strict';
function createAudio(onFallback, onUpdate, queueInfo, trackFor) {
    let active = null, revision = 0;
    const send = async (payload) => {
        if (typeof browser.runtime.sendNativeMessage !== 'function')
            return null;
        let timer;
        try {
            const data = await Promise.race([
                browser.runtime.sendNativeMessage('lingtube', 'audio:' + JSON.stringify(payload)),
                new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3500); })
            ]);
            return typeof data === 'string' ? JSON.parse(data) : data;
        }
        catch (_a) {
            return null;
        }
        finally {
            clearTimeout(timer);
        }
    };
    function silenceWeb() {
        const v = Page.media(document);
        if (v && !v.paused)
            v.pause();
    }
    class Session extends EventTarget {
        constructor(track, quality, ms, paused, duration = 0) {
            super();
            this.id = track.id;
            this.track = track;
            this.quality = quality;
            this.token = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
            this.ms = ms;
            this.paused = paused;
            this.phase = 'loading';
            this.duration = duration;
            this.revision = 0;
        }
        get ended() { return this.phase === 'ended'; }
        get currentTime() { return this.ms / 1000; }
        set currentTime(sec) {
            if (Number.isFinite(sec)) {
                this.ms = Math.max(0, Math.round(sec * 1000));
                this.command('seek');
            }
        }
        play() { this.paused = false; return this.command('resume'); }
        pause() { this.paused = true; return this.command('pause'); }
        schedule() {
            clearTimeout(this.timer);
            if (!document.hidden && active === this)
                this.timer = setTimeout(() => this.command('status'), this.paused ? 1600 : this.phase === 'loading' ? 500 : 950);
        }
        apply(s) {
            if (s.nativeSession && LT.vid(s.id) && s.id !== this.id) {
                this.id = s.id;
                this.track = trackFor(s.id);
                this.duration = 0;
                this.phase = "loading";
            }
            this.sequence = s.sequence;
            this.fromVideo = !!s.fromVideo;
            if (Number.isFinite(s.ms))
                this.ms = s.ms;
            if (Number.isFinite(s.duration) && s.duration > 0)
                this.duration = s.duration / 1000;
            this.reconnecting = !!s.reconnecting && s.phase === 'loading';
            if (s.title)
                this.track.title = s.title.normalize("NFC");
            if (s.author)
                this.track.author = s.author.normalize("NFC");
            if (s.phase === 'failed') {
                const first = this.phase !== 'failed';
                this.phase = 'failed';
                if (first)
                    onFallback(this);
                if (active === this)
                    this.schedule();
                return;
            }
            this.phase = s.phase;
            this.paused = !!s.paused;
            this.codec = s.codec;
            this.rate = s.rate;
            if (this.ended || s.phase === 'expired')
                this.paused = true;
            onUpdate(this, s);
            if (this.ended && !s.nativeSession) {
                this.dispatchEvent(new Event('ended'));
                return;
            }
            if (s.phase !== 'expired')
                this.schedule();
        }
        async command(op) {
            var _a, _b;
            clearTimeout(this.timer);
            const rev = ++this.revision;
            const extra = op === 'start' ? { ...queueInfo(), duration: Math.round(1000 * this.duration), title: (_a = this.track.title) === null || _a === void 0 ? void 0 : _a.slice(0, 300), author: (_b = this.track.author) === null || _b === void 0 ? void 0 : _b.slice(0, 150) } : {};
            const s = await send({ op, token: this.token, id: this.id, quality: this.quality, ms: this.ms, paused: this.paused, sequence: this.sequence, ...extra });
            if (active !== this || rev !== this.revision)
                return;
            if (!(s === null || s === void 0 ? void 0 : s.phase) && op === 'status') {
                this.schedule();
                return;
            }
            this.apply((s === null || s === void 0 ? void 0 : s.phase) ? s : { phase: 'failed' });
        }
    }
    function detach() {
        revision++;
        if (active)
            clearTimeout(active.timer);
        active = null;
    }
    function stop() {
        const old = active;
        detach();
        if (old)
            send({ op: 'stop', token: old.token });
    }
    function start(track, quality, ms = 0, paused = false, duration = 0) {
        if ((active === null || active === void 0 ? void 0 : active.id) === track.id && active.duration > 0)
            duration = active.duration;
        detach();
        active = new Session(track, quality, ms, paused, duration);
        silenceWeb();
        active.command('start');
    }
    async function attach(bookmark, quality) {
        if (active) {
            if (active.phase !== 'expired')
                await active.command('status');
            return;
        }
        const rev = ++revision;
        const s = await send({ op: 'attach', bookmark, quality });
        if (rev !== revision || active || !(s === null || s === void 0 ? void 0 : s.nativeSession) || !LT.vid(s.id) || !s.token)
            return;
        active = new Session(trackFor(s.id), s.quality || quality, s.ms, !!s.paused);
        active.token = s.token;
        silenceWeb();
        active.apply(s);
    }
    function syncQueue() {
        if (active)
            send({ op: 'queue', token: active.token, ...queueInfo() });
    }
    document.addEventListener('play', event => {
        if (active && event.target instanceof HTMLMediaElement)
            event.target.pause();
    }, true);
    window.addEventListener('pagehide', detach);
    return { get active() { return active; }, start, stop, attach, syncQueue, layout: () => send({ op: 'layout' }), fallback: () => send({ op: 'fallback' }), web: data => send({ op: 'web', ...data }) };
}
;
const icons = {
    list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
    moon: 'M21 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11Z',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5M18.5 18.5L20 20M4 20l1.5-1.5M18.5 5.5L20 4',
    gear: 'M10 2h4l.6 2.5 2.2 1.2 2.5-.6 2 3.5-1.8 1.9v3l1.8 1.9-2 3.5-2.5-.6-2.2 1.2L14 22h-4l-.6-2.5-2.2-1.2-2.5.6-2-3.5 1.8-1.9v-3L2.7 8.6l2-3.5 2.5.6 2.2-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    heart: 'M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z',
    prev: 'M4 4h2v16H4zM20 4 8 12l12 8Z', next: 'M18 4h2v16h-2zM4 4l12 8L4 20Z',
    play: 'M6 3v18l14-9Z', pause: 'M6 4h4v16H6ZM14 4h4v16h-4Z',
    video: 'M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-4v12l-6-4',
    headset: 'M3 15v-3a9 9 0 1 1 18 0v3M3 14h4v7H5q-2 0-2-2ZM21 14h-4v7h2q2 0 2-2Z',
    close: 'M5 5l14 14M19 5 5 19', shuffle: 'M3 6h2c6 0 7 12 13 12h3M18 15l3 3-3 3M3 18h2q3 0 5-4M14 9q2-3 4-3h3M18 3l3 3-3 3',
    folder: 'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM8 14h8M12 10v8',
    chevron: 'M9 6l6 6-6 6'
};
function icon(name) {
    const fill = ['prev', 'next', 'play', 'pause'].includes(name);
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (fill ? 1 : 2) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[name] + '"/></svg>';
}
;
'use strict';
function createAmbient(root, $) {
    const layers = [$('skyA'), $('skyB')];
    function anchorBackdrop() {
        const bottom = $('title').getBoundingClientRect().bottom - root.getBoundingClientRect().top;
        if ($('title').getClientRects().length)
            $('sky').style.setProperty('--end-title', Math.max(0, bottom) + 'px');
    }
    const observer = new ResizeObserver(anchorBackdrop);
    for (const el of [root, $('title'), $('inner'), $('upnext')])
        observer.observe(el);
    let frame = 0;
    $('player').addEventListener('scroll', () => {
        if (!frame)
            frame = requestAnimationFrame(() => { frame = 0; anchorBackdrop(); });
    }, { passive: true });
    let photo = $('photo'), prior = $('prior'), pending = null, id = '', timeout = 0;
    const shutter = $('shutter');
    const effects = new Set();
    function animate(el, frames, duration, finish) {
        const a = el.animate(frames, { duration, easing: 'linear' });
        effects.add(a);
        a.onfinish = () => { effects.delete(a); finish === null || finish === void 0 ? void 0 : finish(); };
    }
    function conceal(el) { el.hidden = true; el.removeAttribute('src'); }
    function settle() {
        for (const a of effects) {
            a.onfinish = null;
            a.cancel();
        }
        effects.clear();
        conceal(prior);
    }
    let buffers = null;
    function prepare(img) {
        const h = Math.min(img.naturalHeight, img.naturalWidth * 9 / 16);
        if (!buffers)
            buffers = layers.map(() => document.createElement('canvas'));
        for (let i = 0; i < layers.length; i++) {
            const buffer = buffers[i];
            buffer.width = layers[i].width;
            buffer.height = layers[i].height;
            const dst = buffer.getContext('2d');
            dst.filter = i === 0 ? 'blur(1.15px)' : 'blur(3.5px)';
            dst.drawImage(img, 0, (img.naturalHeight - h) / 2, img.naturalWidth, h, -12, -6.75, buffer.width + 24, buffer.height + 13.5);
        }
    }
    function publish() {
        for (let i = 0; i < layers.length; i++) {
            const dst = layers[i].getContext('2d');
            dst.globalCompositeOperation = 'copy';
            dst.drawImage(buffers[i], 0, 0);
            layers[i].style.opacity = '1';
        }
    }
    function transition(direction) {
        const old = prior;
        if (old.hidden)
            return;
        old.style.opacity = '0';
        const done = () => conceal(old);
        if (!$('effects').checked || root.classList.contains('screen') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            done();
            return;
        }
        if (root.classList.contains('split')) {
            animate(old, [{ opacity: 1 }, { opacity: 0 }], 200, done);
            return;
        }
        if (innerWidth < 760) {
            animate(old, [{ opacity: 1 }, { opacity: 0 }], 180, done);
            return;
        }
        shutter.classList.toggle('reverse', direction < 0);
        animate(shutter, [{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .9 }, { opacity: 0 }], 300);
        for (const [blade, side] of [[$('bladeL'), -1], [$('bladeR'), 1]]) {
            const full = 'translateX(0%) scaleX(1)';
            animate(blade, [{ transform: 'translateX(' + (side * 100) + '%) scaleX(1)', easing: 'ease-in-out' },
                { transform: full, offset: .40 }, { transform: full, offset: .44, easing: 'ease-in-out' },
                { transform: 'translateX(0%) scaleX(0)' }], 300);
        }
        animate(old, [{ opacity: 1 }, { opacity: 1, offset: .41 }, { opacity: 0, offset: .42 }, { opacity: 0 }], 300, done);
    }
    function load(next, direction = 1) {
        if (next === id)
            return;
        id = next;
        settle();
        clearTimeout(timeout);
        function cancel() {
            if (pending) {
                pending.onload = pending.onerror = null;
                pending.removeAttribute('src');
                pending = null;
            }
        }
        cancel();
        function reset() {
            cancel();
            clearTimeout(timeout);
            conceal(photo);
            for (const layer of layers)
                layer.style.opacity = '0';
        }
        if (!next) {
            reset();
            return;
        }
        timeout = setTimeout(reset, 12000);
        const width = Math.min(root.classList.contains('split') ? 640 : 1280, $('cover').clientWidth * (devicePixelRatio || 1));
        const choices = [['maxresdefault', 640], ['sddefault', 600], ['hqdefault', 450], ['mqdefault', 300]]
            .slice(width <= 320 ? 3 : width <= 480 ? 2 : width <= 700 ? 1 : 0);
        function request(i, anonymous = true) {
            if (i >= choices.length) {
                reset();
                return;
            }
            const [name, minWidth] = choices[i];
            const img = pending = new Image();
            img.decoding = 'async';
            img.fetchPriority = 'high';
            if (anonymous)
                img.crossOrigin = 'anonymous';
            const ready = async (ok) => {
                if (pending !== img)
                    return;
                img.onload = img.onerror = null;
                if (ok && img.naturalWidth >= minWidth && img.naturalHeight >= 165) {
                    try {
                        await img.decode();
                    }
                    catch (_a) {
                        if (!img.naturalWidth)
                            ok = false;
                    }
                    if (pending !== img || next !== id)
                        return;
                    if (ok) {
                        clearTimeout(timeout);
                        let prepared = false;
                        try {
                            prepare(img);
                            prepared = true;
                        }
                        catch (_b) { }
                        requestAnimationFrame(() => {
                            if (pending !== img || next !== id)
                                return;
                            pending = null;
                            if (prepared)
                                publish();
                            else {
                                for (const layer of layers)
                                    layer.style.opacity = '0';
                            }
                            img.alt = '';
                            prior.replaceWith(img);
                            prior = photo;
                            prior.id = 'prior';
                            photo = img;
                            photo.id = 'photo';
                            transition(direction);
                        });
                        return;
                    }
                }
                if (!ok && anonymous && (i === 0 || i === choices.length - 1))
                    request(i, false);
                else
                    request(i + 1);
            };
            img.onload = () => ready(true);
            img.onerror = () => ready(false);
            img.src = 'https://i.ytimg.com/vi/' + next + '/' + name + '.jpg';
        }
        request(0);
    }
    return { load, settle, retry() { if (id) {
            const key = id;
            id = '';
            load(key);
        } } };
}
;
'use strict';
const template = `
<style>
:host{all:initial!important;position:fixed!important;top:0!important;bottom:0!important;left:0!important;right:0!important;inset:0!important;display:block!important;z-index:2147483647!important;pointer-events:none!important}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
#frame{--red:#df2636;--pad:clamp(14px,4vw,34px);width:100%;height:100%;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;font:16px/1.32 "LingTube Roboto",Roboto,sans-serif;pointer-events:auto;color-scheme:light}
#frame.dark{--red:#ff7280;color-scheme:dark}
#frame.web{background:transparent;pointer-events:none}
.web header,.web main{display:none}
#return{display:none}
.web #return{display:flex;position:absolute;bottom:18px;right:14px;pointer-events:auto;background:#20232d;color:#fff;padding:0 16px;box-shadow:0 4px 12px #0004}
button,input{font:inherit;color:inherit;border:none;accent-color:var(--accent)}
button{display:flex;align-items:center;justify-content:center;gap:7px;padding:0 4px;min-width:46px;min-height:46px;border-radius:15px;background:none;font-weight:500;cursor:pointer}
button:active{background:var(--soft);transform:scale(.92)}
button.active{color:var(--red);background:var(--soft)}
button:disabled{opacity:.44}
svg{width:25px;height:25px;flex:none}
header,.line,nav,.buttons,.bar{display:flex;justify-content:space-between;align-items:center}
header{height:clamp(56px,9vh,84px);padding:0 var(--pad);flex:none}
#google{border-radius:26px;margin-right:auto}
#google b{color:#3676e2;font-weight:700}
#heading{overflow-wrap:anywhere;min-width:0}
main{display:flex;min-height:0;flex:1;position:relative}
#player,aside{flex:1;min-width:0;overflow:auto;padding:4px var(--pad) 12px;overscroll-behavior:contain}
#inner{display:flex;flex-direction:column;justify-content:space-between;min-height:100%;gap:8px}
#cover{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:clamp(124px,min(51vw,34vh),460px);overflow:hidden}
#cover img{position:absolute;width:100%;height:100%;object-fit:cover;top:0;left:0;inset:0}
#cover svg{width:54px;height:54px;color:white}
/* Reserve both title lines so the seek bar and transport never shift on a skip. */
.meta:before,.caption{grid-area:1/1;min-width:0}
.meta:before{content:"";font-size:var(--title-size);height:calc(var(--title-height,2.60em) + 1.45 * var(--artist-size) + 6px)}
.meta{display:grid;align-items:center;text-align:center;position:relative;padding-inline:clamp(35px,4vw,58px)}
#heart{position:absolute;top:calc(50% - 23px);right:-6px;color:var(--muted)}
#heart.active{color:#ff695d;background:none}
#heart.active svg{fill:currentColor}
h1,h2,p{margin:0}
.meta{--title-size:clamp(21px,5.9vw,34px)}h1{font-size:var(--title-size);line-height:1.30;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
p{font-size:15px;line-height:1.45;color:var(--muted);margin:6px 0;overflow-wrap:anywhere}
.meta{--artist-size:clamp(16px,4vw,21px)}.caption p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#progress{width:100%;margin:0;height:28px;display:block}
.bar{color:var(--muted);font-size:14px;font-weight:500;font-variant-numeric:tabular-nums}
.buttons{justify-content:space-evenly}
.buttons button{width:clamp(54px,16vw,90px);height:clamp(54px,16vw,90px);border-radius:50%}
.buttons svg{width:clamp(29px,7vw,42px);height:clamp(29px,7vw,42px)}
#play{width:clamp(64px,19vw,100px);height:clamp(64px,19vw,100px)}
nav{padding:6px 0 0;border-top:1px solid var(--line)}
nav button{flex:1;flex-direction:column;gap:4px;font-size:clamp(14px,3.8vw,20px);min-height:55px}
nav svg{width:28px;height:28px}
aside{display:none}
.open aside{position:absolute;display:block;top:0;left:0;right:0;bottom:0;inset:0;z-index:4}
h2{font-size:22px}
.row,.entry{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}
.entry{justify-content:space-between;min-height:59px}
.entry input{background:var(--soft);border-radius:12px;padding:10px;min-width:24px;min-height:24px}
form{display:flex;gap:6px;margin:12px 0}
form input{min-width:0;flex:1;padding:12px;border:1px solid var(--line);background:var(--soft);border-radius:13px;font-size:16px}
form button{color:white;background:#006967}
.item{flex:1;justify-content:flex-start;text-align:left;min-width:0;padding:0;gap:12px}
.item span{min-width:0;flex:1}
.item b{font-size:16px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
small{display:block;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px;font-size:14px;font-weight:400}
.item img{width:31%;max-width:210px;aspect-ratio:16/9;object-fit:cover;border-radius:9px;background:var(--soft)}
.action{width:100%;min-height:48px;background:var(--soft);margin:9px 0;padding:8px;font-size:15px}
#notice{position:absolute;left:50%;transform:translateX(-50%);top:8px;width:max-content;max-width:93%;padding:8px 14px;background:#262a34;color:#fff;border-radius:14px;pointer-events:none;font-size:15px;z-index:6}
@media(min-width:535px) and (min-aspect-ratio:1/1){
#frame{--pad:clamp(13px,2.4vw,38px)}
aside,.open aside{position:static;display:block;border-left:1px solid var(--line);flex:.93}
.meta{--title-size:clamp(21px,2.7vw,36px)}
#player,aside{padding-top:12px}
}
@media(max-height:560px) and (min-width:535px){
header{height:48px}
#inner{gap:2px}
#player,aside{padding-top:4px;padding-bottom:3px}
.meta{--title-height:1.30em}
.meta{--title-size:17px}h1{white-space:nowrap;text-overflow:ellipsis;display:block}
.meta{--artist-size:13px}.caption p{margin:2px 0}
.buttons button,#play{width:46px;height:46px}
.buttons svg{width:26px;height:26px}
nav{padding:2px 0 0}
nav button{font-size:13px;min-height:43px;gap:0}
nav svg{height:22px}
#progress{height:18px}
.bar{font-size:12px}
#google{min-height:40px}
}
@media(max-width:350px){#google{padding:0 9px;font-size:14px}header{gap:0}header button{min-width:40px}nav button{font-size:13px}}
@media(max-height:635px) and (max-width:534px){#cover{height:26vh}#inner{gap:5px}.meta{--title-size:19px}#play{height:60px;width:60px}nav{padding-top:3px}}

#frame{--bg:#eff8f7;--ink:#082c40;--muted:#37596a;--soft:#0c64720e;--line:#0c566628;--a:#000;--accent:var(--a);--glow:#000;--veil:#f2faf9;isolation:isolate;overflow:hidden}
#frame.dark{--bg:#051424;--ink:#f6fbff;--muted:#c0d2dd;--soft:#b8e9ff15;--line:#bbe0f334;--a:#fff;--glow:var(--a);--veil:#061827}
#sky{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;pointer-events:none;overflow:hidden;z-index:-1;background:radial-gradient(ellipse at 17% 14%,#ffd7b9,transparent 48%),linear-gradient(136deg,#dcf5ef,#a1d4dd 48%,#e4f9f5)}
.dark #sky{background:radial-gradient(ellipse at 8% 12%,#815449,transparent 48%),linear-gradient(130deg,#253d54,#094859 58%,#07212a)}
#sky canvas{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;width:100%;height:100%;object-fit:cover;opacity:0}
#sky:after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;inset:0;background:linear-gradient(180deg,
  #f4fbfa76 0%,#f4fbfa45 13%,#f4fbfa4d 32%,#f4fbfaa6 43%,#f4fbfaa0 49%,
  #f4fbfa83 58%,#f4fbfa64 68%,#f4fbfa95 81%,#f4fbfaa4 100%)}
.dark #sky:after{background:linear-gradient(180deg,#03152487,#0315244d 23%,#031524b6 44%,#031524a6 56%,#03152471 69%,#0315249c 80%,#031524bd)}
#frame:not(.dark){--ink:#041e2d;--muted:#122f40;--line:#082c403d}
#frame.dark{--muted:#e1eef6}
#frame:not(.dark) .caption,#frame:not(.dark) .bar,#frame:not(.dark) #upnext,#frame:not(.dark) nav,#frame:not(.dark) #rows{text-shadow:0 1px 4px #ffffff91}
.dark .caption,.dark .bar,.dark #upnext,.dark nav,.dark #rows{text-shadow:0 1px 5px #001521}
#frame:not(.dark) #nextLabel{color:color-mix(in srgb,var(--a) 60%,#041e2d)}
#frame:not(.dark) #play{box-shadow:0 0 0 1px #fffa inset,0 0 0 6px #ffffff38,0 5px 24px #06263748}
#frame:not(.dark) .buttons button:not(#play) svg{filter:drop-shadow(0 1px 3px #ffffff99)}
.dark .buttons button:not(#play) svg{filter:drop-shadow(0 1px 3px #001521)}
/* The foreground stays sharp. Fade in the softer backdrop at the title baseline. */
#sky #skyB,#sky .soft{pointer-events:none;
  mask-image:linear-gradient(transparent calc(var(--end-title,47vh) - 4px),#0009 calc(var(--end-title,47vh) + 19px),black calc(var(--end-title,47vh) + 66px));
  }
#sky .soft{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;z-index:1;background:linear-gradient(#eff8f77a,#eff8f790 68%,#eff8f7c5)}
.dark #sky .soft{background:linear-gradient(#04162566,#04162592 68%,#041625c4)}

.web #sky,.large #sky{display:none}
.screen #sky{clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,var(--x) var(--y),var(--x) var(--bot),var(--end) var(--bot),var(--end) var(--y),var(--x) var(--y))}
header{position:relative;gap:clamp(4px,1.25vw,18px);background:linear-gradient(180deg,#ffffff69,#ffffff33);border:0}
.dark header{background:linear-gradient(180deg,#0615239c,#0a1d2c6b)}
header:after{content:"";position:absolute;bottom:0;left:0;right:0;height:1px;opacity:.87;background:linear-gradient(90deg,transparent,var(--glow) 20%,var(--glow) 82%,transparent);box-shadow:0 0 10px var(--glow)}
#rail{pointer-events:none;position:absolute;display:block}
#rail{top:0;left:0;right:0;bottom:0;inset:0;overflow:hidden}
#rail:after{content:'';position:absolute;left:11%;width:68%;bottom:7%;height:2px;background:linear-gradient(90deg,transparent,var(--glow) 45%,transparent);transform:rotate(-5deg);filter:drop-shadow(0 0 3px var(--glow));opacity:.6}
header button{z-index:1}
button{transition:transform .14s}
#google,#google.connected{color:var(--ink);font-size:clamp(15px,2.65vw,30px);font-weight:500;padding:0 3px;background:none}
#google.connected b{color:var(--a)}
#google b{font-size:1.33em}
#heading,#nextLabel{display:flex;align-items:center;gap:.66em}
#heading:before,#nextLabel:before{display:inline-block;content:'';margin-left:.2em;width:.85em;height:.72em;transform:skewX(-25deg);background:repeating-linear-gradient(90deg,var(--a) 0 15%,transparent 15% 34%)}
#cover{border-radius:clamp(12px,2vw,24px);box-shadow:0 9px 22px -10px #00233762,0 0 18px color-mix(in srgb,var(--glow) 19%,transparent);background:radial-gradient(ellipse at 15% 22%,#f5b37d,transparent 51%),linear-gradient(140deg,#316f80,#004851 63%,#062539)}
#cover:not(.screen #cover):after{content:'';position:absolute;top:0;left:0;right:0;bottom:0;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #fff4;pointer-events:none}
#cover img{pointer-events:none}
#prior{z-index:1}
#shutter{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;pointer-events:none;z-index:2;opacity:0;transform:skewX(-26deg);--h:205;--edge:hsl(var(--h) 100% 91%)}
#shutter.reverse{transform:skewX(26deg)}
#shutter i{position:absolute;inset-block:-2%;width:72%;background:linear-gradient(var(--angle,135deg),hsl(var(--h) 98% 82%),hsl(var(--h) 82% 55%) 36%,hsl(var(--h) 78% 34%) 82%,hsl(var(--h) 75% 23%));box-shadow:inset 2px 0 var(--edge),inset -2px 0 hsl(var(--h) 100% 81% / .78),0 0 15px hsl(var(--h) 95% 68% / .6)}
#shutter i:before{content:"";position:absolute;inset-block:0;width:11%;background:linear-gradient(90deg,#02151f88 40%,hsl(var(--h) 80% 57% / .38) 40%)}
#bladeL:before{left:100%}
#bladeR:before{right:100%;transform:scaleX(-1)}
#shutter i:after{content:"";position:absolute;inset-block:0;width:2px;background:#ffffff55}
#bladeL{--angle:225deg;right:calc(50% - .5px);transform-origin:right}
#bladeL:after{left:9%}
#bladeR:after{right:9%}
#bladeR{left:calc(50% - .5px);transform-origin:left}
h1{font-weight:700;letter-spacing:normal}
.caption p{font-size:var(--artist-size);margin:3px 0;font-weight:500}
#play{background:var(--a);color:var(--bg);box-shadow:0 0 0 1px #fff3 inset,0 0 0 6px color-mix(in srgb,var(--glow) 9%,transparent),0 4px 24px color-mix(in srgb,var(--glow) 36%,transparent);transition:transform .15s}
#shuffle[aria-pressed=true],#video[aria-pressed=true]{color:var(--a);background:color-mix(in srgb,var(--glow) 23%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--glow) 32%,transparent),0 0 16px color-mix(in srgb,var(--glow) 12%,transparent)}
#progress{appearance:none;background:transparent;cursor:pointer;--track:linear-gradient(90deg,var(--glow) var(--pct,0%),color-mix(in srgb,var(--muted) 33%,transparent) var(--pct,0%))}
#progress::-moz-range-track{height:5px;border-radius:5px;background:var(--track)}
#progress::-webkit-slider-runnable-track{height:5px;border-radius:5px;background:var(--track)}
#progress::-moz-range-thumb{border-radius:50%;background:var(--glow);width:16px;height:16px;border:0;box-shadow:0 0 10px color-mix(in srgb,var(--glow) 65%,transparent)}
#progress::-webkit-slider-thumb{appearance:none;border-radius:50%;background:var(--glow);width:16px;height:16px;margin-top:-5.5px;box-shadow:0 0 10px color-mix(in srgb,var(--glow) 65%,transparent)}
#upnext{width:100%;align-items:center;gap:14px;min-width:0;border-top:1px solid var(--line);border-radius:0;padding:10px 0;text-align:left;justify-content:flex-start}
#upnext img{width:26%;aspect-ratio:16/9;object-fit:cover;border-radius:10px}
#upnext span{flex:1;min-width:0}
#nextLabel{font-size:clamp(11px,2.6vw,17px);letter-spacing:.15em;text-transform:uppercase;color:var(--a);margin:0 0 4px;font-weight:700}
#nextTitle{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:clamp(15px,3.45vw,25px)}
time{font-variant-numeric:tabular-nums;font-weight:500;font-size:.92em;white-space:nowrap;color:var(--muted)}
.open aside{background:var(--veil)}
#query,.entry input,select,.action{background-color:color-mix(in srgb,var(--bg) 85%,var(--a) 7%)}
option{background:var(--bg);color:var(--ink)}
.row{content-visibility:auto;contain-intrinsic-size:auto 84px}
#rows{overflow:hidden}
#rows .window{position:relative;overflow-anchor:none}
#rows .window .row{position:absolute;inset-inline:0;content-visibility:visible;overflow:hidden;padding-block:6px}
#rows .window .item{height:100%}
#rows .window img{max-height:100%}
#rows .window b{font-size:clamp(16px,2.1vw,26px)}
@media(min-width:535px) and (min-aspect-ratio:1/1){
 #upnext{display:none}
 #player{flex:1.15}
 .open aside{background:color-mix(in srgb,var(--veil) 88%,transparent)}
 header{height:clamp(54px,8vh,100px)}
 header button{min-width:clamp(46px,6.3vw,94px);min-height:clamp(42px,5.3vh,76px)}
 header svg{width:clamp(24px,3.3vw,48px);height:clamp(24px,3.3vw,48px)}
 #frame:not(.open) aside{padding-top:clamp(15px,7.7vh,106px)}
 #cover{height:min(27vw,36vh,480px)}
 #heading{font-size:clamp(22px,3vw,42px)}
 .item b{font-size:clamp(16px,2.3vw,32px)}
 small,.row time{font-size:clamp(14px,1.9vw,26px)}
 .row{padding-block:clamp(10px,1.85vh,26px)}
 #frame:not(.open) #rows{margin-top:2.6vh}
 #frame:not(.open) .item img{width:36%}
}
@media(min-height:720px) and (min-width:535px){
 .buttons button,#play{width:min(9.5vh,12vw,136px);height:min(9.5vh,12vw,136px)}
 .buttons svg,#heart svg{width:clamp(33px,4vw,58px);height:clamp(33px,4vw,58px)}
 nav svg{height:clamp(28px,3.2vw,48px);width:clamp(28px,3.2vw,48px)}
 .meta{--title-size:clamp(30px,4vw,58px)}
 .meta{--artist-size:clamp(20px,2.3vw,33px)}
 .bar,nav button{font-size:clamp(17px,2vw,28px)}
 nav{padding-top:1.5vh}
 #player{padding-block:clamp(14px,3vh,64px) 2vh}
}
@media (min-width:535px) and (max-height:620px){
 header{height:48px}
 #cover{height:clamp(68px,calc(100vh - 250px),26vw)}
 nav{padding:2px 0 0}
 #frame:not(.open) aside{padding-top:12px}
 #frame:not(.open) #rows{margin-top:4px}
 .row{padding-block:7px}
 #heading{font-size:20px}
}
@media (max-aspect-ratio:1/1) and (min-height:636px){
 #cover{height:min(51.5vw,calc(100vh - 492px),34vh);min-height:132px}
 #inner{padding-top:clamp(0px,calc(12vh - 82px),55px)}
}
@media(max-aspect-ratio:1/1) and (min-height:900px){
 header{height:8vh}
 header button{min-height:6.1vh;min-width:8.3vh}
 header svg{height:4.4vh;width:4.4vh}
 #google,#google.connected{font-size:clamp(18px,4.1vw,31px)}
 #cover{height:min(53vw,32vh)}
 .meta{--title-size:clamp(29px,7.6vw,55px)}
 .meta{--artist-size:clamp(19px,4.4vw,29px)}
}
@media(max-height:690px){#upnext{display:none}}
@media(max-height:585px) and (max-width:534px){#inner{gap:2px}#cover{height:23vh}.meta{--title-size:18px}nav button{min-height:49px}}
#hole{display:none;position:fixed;pointer-events:none;border-radius:16px;box-shadow:0 0 0 220vmax var(--bg)}
#frame.screen{background:transparent;isolation:isolate}
.screen #hole{display:block;z-index:-1}
.screen #cover{background:none;filter:none;box-shadow:none}
.screen #cover>*,.large header,.large aside,.large #inner>:not(#cover){display:none}
.large #cover{position:fixed;z-index:6;top:0;left:0;right:0;bottom:0;inset:0;width:100%;height:100%;border-radius:0;transform:none}
.large #hole{border-radius:0}

select{font:inherit;font-size:15px;color:var(--ink);background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:46px;max-width:59%}
#streamInfo{font-variant-numeric:tabular-nums;background:var(--soft);border-radius:12px;padding:12px}
#frame{font-synthesis:none}
.item b,#nextTitle{font-weight:500}
#settings .entry,#settings p,#settings select{font-weight:400}
#appVersion{font-variant-numeric:tabular-nums;text-align:center;padding:14px 0 6px;border-top:1px solid var(--line);color:var(--muted);font-size:14px;line-height:1.6}
#appVersion strong{display:block;font-weight:700;color:var(--ink);font-size:16px}
#frame.split #cover{box-shadow:0 3px 9px #00233732}
#frame.split #play{box-shadow:0 0 0 3px color-mix(in srgb,var(--glow) 12%,transparent)}
#frame.split .buttons button:not(#play) svg,#frame.split #rail:after{filter:none}
#frame.split header:after,#frame.split #shuffle,#frame.split #video{box-shadow:none}
#frame.split .caption,#frame.split .bar,#frame.split nav,#frame.split #rows,#frame.split #upnext{text-shadow:none}
#frame.split #shutter{display:none}
#frame.split button{transition:none}
@media(max-aspect-ratio:1/1){
 #frame.split #player{padding-top:clamp(16px,2.8vh,20px)}
 #frame.split #inner{padding-top:0}
 #frame.split #cover{height:min(51.75vw,calc(100vh - 420px),31vh);min-height:106px}
 #frame.split .meta{--title-size:clamp(18px,5.35vw,29px);--artist-size:clamp(14px,3.9vw,21px);padding-inline:34px}
 #frame.split #title{display:-webkit-box;-webkit-line-clamp:2;white-space:normal}
 #frame.split .meta:before{--title-height:2.6em}
}
@media(max-aspect-ratio:1/1) and (max-height:760px){
 #frame.split #upnext{display:none}
}
@media(max-aspect-ratio:1/1) and (max-height:540px){
 #frame.split #player{padding-top:16px;padding-bottom:5px}
 #frame.split #cover{height:min(46vw,25vh);min-height:76px}
 #frame.split #inner{gap:3px}
}
@media(max-aspect-ratio:1/1) and (max-height:455px){
 #frame.split #cover{height:clamp(50px,calc(100vh - 333px),106px);min-height:50px}
 #frame.split header{height:46px}
 #frame.split .buttons button{height:48px;width:48px}
 #frame.split .meta{--title-size:16px;--artist-size:13px}
}
/* Keep transport controls reachable when the launcher allocates a short pane. */
#frame.split #inner{height:100%}
#frame.split #inner>:not(#cover){flex-shrink:0}
#frame.split #cover{flex-shrink:1}
@media(min-width:535px) and (min-aspect-ratio:1/1) and (min-height:561px){
 #frame.split #player{padding-block:clamp(16px,2.6vh,20px) 8px}
 #frame.split #inner{gap:5px;padding-top:0}
 #frame.split #cover{height:min(26vw,34vh,480px);min-height:98px}
 #frame.split .meta{--title-size:clamp(20px,min(3vw,4.5vh),42px);--artist-size:clamp(15px,2.8vh,26px)}
 #frame.split .buttons button,#frame.split #play{width:clamp(60px,10vh,110px);height:clamp(60px,10vh,110px)}
}
@media(min-width:535px) and (min-aspect-ratio:1/1) and (max-height:560px){
 #frame.split #player{padding-top:clamp(6px,calc(10vh - 24px),16px)}
 #frame.split #cover{min-height:55px}
}
@media(max-width:534px) and (min-height:480px) and (max-height:760px){
 #frame.split:not(.large) #player{padding-top:4.7vh;padding-bottom:6px}
 #frame.split #inner{padding-top:0;height:100%;gap:6px}
 #frame.split:not(.large) #inner #cover{height:51.75vw;max-height:calc(100vh - 335px);min-height:65px;flex-shrink:1}
 #frame.split #upnext{display:none}
}
#frame.large #inner #cover{height:100%;max-height:none;width:100%}
.screen #cover{background:#10161b;color:white}
.screen #cover:before{content:'Đang tải video…';font-size:15px}
@supports not (width:clamp(1px,2vw,3px)){
#frame{--pad:4vw}header{height:54px}#cover{height:30vh}#frame .meta{--title-size:20px;--artist-size:15px}
#play{width:66px;height:66px}
}
#frame #prev,#frame #next{color:#000}
#frame.dark #prev,#frame.dark #next{color:#fff}
#frame #prev svg,#frame #next svg{filter:none}
#frame #eq{position:absolute;left:-7px;top:calc(50% - 23px);height:46px;width:46px;min-width:46px;z-index:2;font-size:13px;font-weight:700;letter-spacing:.45px;padding:0;color:var(--muted)}
#eq span{display:grid;place-items:center;border:1.5px solid currentColor;border-radius:10px;min-width:34px;height:30px}
#eq[aria-pressed=true] span{background:var(--a);color:var(--bg);border-color:transparent}
#eq:disabled{opacity:.46}
#frame .meta,#frame.split .meta{padding-left:clamp(40px,4vw,58px);padding-right:clamp(40px,4vw,58px)}
#frame #effects{width:44px;min-width:44px;height:25px;min-height:25px;appearance:none;-webkit-appearance:none;border:0;border-radius:20px;position:relative;background:#7c898e;cursor:pointer}
#frame #effects:checked{background:var(--a)}
#frame #effects:after{content:'';position:absolute;background:white;top:3px;left:3px;border-radius:50%;width:19px;height:19px;box-shadow:0 1px 4px #0003}
#frame #effects:checked:after{left:22px;background:var(--bg)}
#frame{--a:#000;--ink:#000;--muted:#252629;--glow:#000;--bg:#fff;--tint:#0000000e;--inverted:white;--line:#0002}
#frame:not(.dark){--ink:#000;--muted:#191c20}
#frame.dark{--a:white;--ink:white;--muted:#eef1f5;--glow:white;--bg:#0b1119;--tint:#ffffff19;--inverted:#000;--line:#fff3}
#frame header{gap:4px}
#frame header button{width:46px;height:46px;min-width:46px;padding:0}
#frame header #google{width:auto;flex-shrink:1;min-width:0;white-space:nowrap;gap:6px}
#frame header #google b{color:var(--ink)}
#frame #qual{width:52px}
#qual span{display:grid;place-items:center;font:750 14px/1 "LingTube Roboto",sans-serif;letter-spacing:.4px;width:42px;height:29px;border:1.7px solid currentColor;border-radius:9px}
#qual:disabled span{font-size:11px}
#frame #play,#frame #eq[aria-pressed=true] span{background:var(--ink);color:var(--inverted);border:0;box-shadow:none}
#frame #play{box-shadow:0 0 0 4px var(--tint)}
#frame #heart{color:var(--ink)}
#frame #heart.active{color:#d62c4d}
#frame #video[aria-pressed=true],#frame #shuffle[aria-pressed=true]{background:var(--tint);color:var(--ink);box-shadow:none}
#frame #rail:after{display:none}
#frame header:after{background:var(--line);box-shadow:none;height:1px}
#frame #progress::-webkit-slider-thumb{box-shadow:none}
#frame #cover{box-shadow:0 3px 10px #0002;background:#000}
#frame.dark #sky .soft{background:linear-gradient(180deg,#0a111928,#07111cb0 47%,#091321e5)}
#frame #sky canvas{object-fit:cover}
#frame .meta #artist{font-size:15px}
@media(max-width:350px){
#frame header{gap:0}#frame header button{min-width:44px;width:44px}
#frame header #google{font-size:13px}
#frame #qual{width:46px}
}
@media(max-width:308px){#frame header #google{font-size:0}#frame header #google b{font-size:22px}}
#frame:not(.dark) #sky:after{opacity:1;background:linear-gradient(180deg,#fff9 0%,#fff3 20%,#fff2 40%,#ffffffe0 52%,#ffffff77 68%,#fff7)}
#frame.dark #sky:after{opacity:1;background:linear-gradient(180deg,#081323aa 0%,#07101f38 20%,#07101f38 39%,#08111fbd 53%,#07101f77 68%,#07101f44)}
#frame:not(.dark) #sky .soft{background:linear-gradient(#ffffff15,#ffffff97 45%,#f8fafcca)}
#frame #qual[hidden]{display:none}
#frame #qual span{display:flex;align-items:center;justify-content:center}
#frame #qual:disabled{opacity:.7}
#frame #google b{color:var(--ink)}
#frame #eq[aria-pressed=false]{color:var(--ink)}
#frame #progress{--track:linear-gradient(90deg,var(--ink) var(--pct,0%),var(--empty) var(--pct,0%))}
#frame{--empty:#0003}
#frame.dark{--empty:#fff5}
#frame #cover:after{display:none}
#frame #video[aria-pressed=true],#frame #shuffle[aria-pressed=true]{color:var(--ink)}
@media(min-width:535px) and (min-aspect-ratio:1/1){
 #frame header button{width:clamp(46px,6.3vw,94px);height:clamp(44px,7vh,74px)}
 #frame header #qual{width:clamp(52px,6.5vw,90px)}
 #frame header #qual span{width:clamp(42px,5vw,70px);height:clamp(29px,4.4vh,46px);font-size:clamp(14px,1.75vw,22px)}
 #frame .meta #artist{font-size:var(--artist-size)}
}
</style>
<div id="frame"><div id="hole"></div>
<div id="sky" aria-hidden="true"><i class="soft"></i><canvas id="skyA" width="320" height="180"></canvas><canvas id="skyB" width="160" height="90"></canvas></div>
<header><div id="rail" aria-hidden="true"></div>
<button id="google" aria-label="Kết nối Google"><b>G</b> Kết nối</button>
<button id="qual" aria-label="Chất lượng video" hidden disabled><span>SD</span></button>
<button id="shuffle" data-i="shuffle" aria-label="Trộn bài"></button>
<button id="themeBtn" data-i="moon" aria-label="Đổi sáng tối"></button>
<button id="settingsBtn" data-i="gear" aria-label="Cài đặt"></button>
</header>
<main>
<section id="player"><div id="inner">
<button id="cover" data-i="headset" aria-label="Chọn bài"><img id="prior" alt="" hidden><img id="photo" alt="" hidden><span id="shutter" aria-hidden="true"><i id="bladeL"></i><i id="bladeR"></i></span></button>
<div class="meta"><div id="caption" class="caption"><h1 id="title">Chọn bài để nghe</h1><p id="artist">Tìm kiếm hoặc thêm danh sách phát</p></div><button id="eq" aria-label="EQ Bass và Treble" aria-pressed="true"><span>EQ</span></button><button id="heart" data-i="heart" aria-label="Yêu thích"></button></div>
<div><input type="range" min="0" max="100" value="0" step=".1" id="progress" aria-label="Tua"><div class="bar"><span id="elapsed">0:00</span><span id="duration">0:00</span></div></div>
<div class="buttons"><button id="prev" data-i="prev" aria-label="Bài trước"></button><button id="play" data-i="play" aria-label="Phát"></button><button id="next" data-i="next" aria-label="Bài tiếp"></button></div>
<button id="upnext" hidden><img id="nextArt" alt=""><span><small id="nextLabel">Tiếp theo</small><b id="nextTitle"></b></span><time id="nextTime"></time></button>
<nav><button id="libraryBtn" data-i="list">Danh sách</button><button id="searchBtn" data-i="search">Tìm kiếm</button><button id="video" data-i="video">Video</button></nav>
</div></section>
<aside><div class="line"><h2 id="heading">Tiếp theo</h2><button id="close" data-i="close" aria-label="Đóng"></button></div>
<section id="settings" hidden>
<label class="entry">Hiệu ứng chuyển bài<input id="effects" type="checkbox" role="switch" checked></label>
<label class="entry">Hẹn giờ sáng tối<input id="auto" type="checkbox"></label>
<label class="entry">Chuyển tối<input type="time" id="dusk"></label>
<label class="entry">Chuyển sáng<input type="time" id="dawn"></label>
<p id="note"></p><label class="entry">Trình phát nhạc<select id="engine"><option value="auto">Tự động</option><option value="exo">ExoPlayer</option><option value="web">WebView</option></select></label>
<label class="entry">Chất lượng<select id="quality"><option value="best">Cao nhất khả dụng</option><option value="opus">Ưu tiên Opus</option><option value="aac">Ưu tiên AAC</option><option value="low">Tiết kiệm dữ liệu</option></select></label>
<p id="engineNote"></p><p id="streamInfo"></p>
<button id="ubo" class="action">Bộ lọc Brave · Kiểm tra</button>
<button id="native" class="action">Mở trang YouTube</button>
<button id="outside" class="action">Mở thư viện ở ứng dụng ngoài</button>
<p>WebView vẫn có thể tải hình khi chỉ nghe. Mức kbps của ExoPlayer là ước tính từ thông tin luồng. Chỉ bật video trên màn hình trước khi xe đã đỗ.</p>
<footer id="appVersion"><strong>LingTube</strong><span id="versionText"></span></footer></section>
<section id="browse">
<form id="form" hidden><input id="query" autocomplete="off" type="search" aria-label="Từ khóa hoặc liên kết"><button data-i="search" aria-label="Tìm"></button></form>
<div id="actions"></div><div id="rows"></div>
</section></aside></main>
<button id="return" data-i="headset">Chỉ nghe</button><div id="notice" hidden role="status"></div></div>`;
;
Page.videoId = () => { var _a; return ((_a = Lite.stream) === null || _a === void 0 ? void 0 : _a.id) || null; };
Page.media = () => Lite.stream;
Page.session = () => Lite.account;
;
'use strict';
(async function () {
    var _a, _b;
    if (window.top !== window)
        return;
    if (!document.documentElement)
        await new Promise(resolve => {
            const mo = new MutationObserver(() => { if (document.documentElement) {
                mo.disconnect();
                resolve();
            } });
            mo.observe(document, { childList: true });
        });
    const nfc = value => String(value !== null && value !== void 0 ? value : '').normalize('NFC');
    async function installTypeface() {
        if (!browser.runtime.getURL || !document.fonts)
            return;
        try {
            const url = browser.runtime.getURL('Roboto.ttf');
            const file = await fetch(url);
            if (!file.ok)
                throw Error('font');
            const face = new FontFace('LingTube Roboto', await file.arrayBuffer(), { weight: '100 900', style: 'normal' });
            await face.load();
            document.fonts.add(face);
        }
        catch (_a) {
            console.warn('LingTube: bundled font unavailable');
        }
    }
    installTypeface();
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = template;
    const $ = id => shadow.getElementById(id);
    const root = $('frame');
    shadow.querySelectorAll('[data-i]').forEach(b => b.insertAdjacentHTML('afterbegin', icon(b.dataset.i)));
    document.documentElement.appendChild(host);
    const state = { ...await browser.storage.local.get(null) };
    Lite.account = (_a = state.account) !== null && _a !== void 0 ? _a : null;
    Lite.online = state.online !== false;
    const pins = state.pins || {}, fav = Object.create(null);
    for (const [key, t] of Object.entries(state.fav || {})) {
        const id = Page.fallbackId(t) || (LT.vid(key) ? key : null);
        if (id)
            fav[id] = { id, title: (t === null || t === void 0 ? void 0 : t.title) || 'YouTube', author: (t === null || t === void 0 ? void 0 : t.author) || '' };
    }
    const prefs = { auto: false, dusk: '17:00', dawn: '06:00', dark: false, until: 0, ...state.theme };
    let queue = state.queue || [], source = state.source || '', panel = '', operation = 0, queueVersion = 0;
    let lastId = '', seenMedia = null, timer, seeking = false, lastPos = -1, playerStatus = '', current = null;
    const audio = createAudio(fallback, updateAudio, queueInfo, id => {
        var _a;
        return queue.find(t => t.id === id) ||
            (((_a = state.last) === null || _a === void 0 ? void 0 : _a.id) === id ? state.last : { id, title: 'YouTube', author: '' });
    });
    const videoId = () => { var _a; return ((_a = audio.active) === null || _a === void 0 ? void 0 : _a.id) || Page.videoId(); };
    const media = () => audio.active || Page.media(document);
    let engine = state.engine || 'auto', quality = state.quality || 'best';
    let fallbackId = '';
    const useNative = () => engine !== 'web' && typeof browser.runtime.sendNativeMessage === 'function';
    const save = patch => browser.storage.local.set(patch).catch(() => {
        if (patch.queue === storedQueue)
            storedQueue = null;
        notice('Không lưu được thay đổi.');
    });
    const wide = matchMedia('(min-width:535px) and (min-aspect-ratio:1/1)');
    const stage = createStage(root, $, wide);
    const ambience = createAmbient(root, $);
    let eq = state.eq !== false;
    function updateEq() {
        const disabled = !!Lite.stream && !Lite.stream.nativeVideo;
        const b = $('eq');
        b.disabled = disabled;
        b.setAttribute('aria-pressed', String(eq && !disabled));
        b.title = disabled ? 'EQ không hỗ trợ khi phát bằng WebView' : 'Bass & Treble+';
    }
    $('eq').onclick = () => {
        eq = !eq;
        Lite.send('eq', { enabled: eq });
        updateEq();
        notice(eq ? 'EQ · Bass & Treble+' : 'Đã tắt EQ');
    };
    $('effects').checked = state.effects !== false;
    $('effects').onchange = () => {
        ambience.settle();
        save({ effects: $('effects').checked });
    };
    let sizeTimer, layoutRevision = 0;
    function setSplit(split) {
        if (root.classList.toggle('split', split))
            ambience.settle();
    }
    const embedded = () => screen.width > screen.height && innerWidth < screen.width * .83 || innerWidth <= 534 && innerHeight <= 740 && innerWidth < innerHeight;
    if (embedded())
        setSplit(true);
    async function layout() {
        var _a, _b;
        const rev = ++layoutRevision;
        const state = await audio.layout();
        if (rev !== layoutRevision)
            return;
        if (typeof (state === null || state === void 0 ? void 0 : state.split) === 'boolean' || embedded())
            setSplit(!!(state === null || state === void 0 ? void 0 : state.split) || embedded());
        const version = (state === null || state === void 0 ? void 0 : state.version) || ((_b = (_a = browser.runtime).getManifest) === null || _b === void 0 ? void 0 : _b.call(_a).version);
        if (version)
            $('versionText').textContent = ['Phiên bản ' + version, state === null || state === void 0 ? void 0 : state.arch, (state === null || state === void 0 ? void 0 : state.build) ? 'Build ' + state.build : ''].filter(Boolean).join(' · ');
    }
    $('appVersion').onclick = () => Lite.send('audioHistory');
    const initialLayout = layout();
    window.addEventListener('resize', () => { clearTimeout(sizeTimer); sizeTimer = setTimeout(layout, 150); });
    let direction = ((_b = state.requested) === null || _b === void 0 ? void 0 : _b.direction) === -1 ? -1 : 1;
    let shuffle = !!state.shuffle, original = shuffle && state.original || queue;
    let historyIds = state.historyIds || [], forwardIds = state.forwardIds || [];
    function queueInfo() {
        return { ids: queue.map(t => t.id), names: queue.map(t => (t.title || "").slice(0, 96)), shuffle, historyIds, forwardIds, direction };
    }
    for (const key of ['queue', 'original', 'fav', 'historyIds', 'forwardIds'])
        delete state[key];
    let storedQueue = queue;
    function queueState() {
        storedQueue = queue;
        return { queue, source, shuffle, original: shuffle ? original : null, historyIds, forwardIds };
    }
    function playbackState() {
        return storedQueue === queue ? { source, shuffle, historyIds, forwardIds } : queueState();
    }
    function order(items, id) {
        if (!shuffle)
            return items;
        const rest = items.filter(t => t.id !== id);
        for (let i = rest.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        return items.filter(t => t.id === id).concat(rest);
    }
    function updateList(items, id, keep = false) {
        original = items;
        if (keep && shuffle) {
            const map = new Map(items.map(t => [t.id, t]));
            queue = queue.map(t => { const v = map.get(t.id); map.delete(t.id); return v; }).filter(Boolean).concat([...map.values()]);
        }
        else {
            queue = order(items, id);
            historyIds = [];
            forwardIds = [];
        }
        queueVersion++;
        const playing = audio.active;
        if (playing)
            queueMicrotask(() => { if (playing === audio.active)
                audio.syncQueue(); });
        else if (Lite.stream)
            queueMicrotask(publishVideo);
    }
    $('shuffle').setAttribute('aria-pressed', String(shuffle));
    function engineNote() {
        $('quality').disabled = engine === 'web';
        $('engineNote').textContent = engine === 'web' ? 'YouTube tự chọn chất lượng.' : engine === 'auto' ?
            'Ưu tiên ExoPlayer. Tự chuyển sang WebView khi không có luồng âm thanh riêng.' :
            'Chỉ dùng ExoPlayer cho nhạc. Video ưu tiên ExoPlayer, có WebView dự phòng.';
    }
    $('engine').value = engine;
    $('quality').value = quality;
    engineNote();
    $('engine').onchange = $('quality').onchange = () => {
        engine = $('engine').value;
        quality = $('quality').value;
        engineNote();
        save({ engine, quality });
        if (!current || !videoId() || stage.enabled) {
            notice('Áp dụng cho lần phát nhạc tiếp theo.');
            return;
        }
        const m = media();
        const ms = Math.round(((m === null || m === void 0 ? void 0 : m.currentTime) || 0) * 1000);
        const paused = !!(m === null || m === void 0 ? void 0 : m.paused) && (m === null || m === void 0 ? void 0 : m.phase) !== 'failed';
        if (useNative())
            startAudio(current, ms, paused);
        else if (audio.active)
            toWeb(current, ms, paused, false);
    };
    let timingId = '', knownSeconds = 0;
    function durationFor(track) {
        if (!track)
            return 0;
        if (track.id === timingId && knownSeconds > 0)
            return knownSeconds;
        const value = String(track.duration || '').trim();
        if (!/^\d{1,4}(:[0-5]\d){1,2}$/.test(value))
            return 0;
        return value.split(':').reduce((total, n) => total * 60 + Number(n), 0);
    }
    function startAudio(t, ms, paused) {
        fallbackId = '';
        Lite.stop();
        stage.set(false);
        state.last = t;
        audio.start(t, quality, ms, paused, durationFor(t));
        save({ ...playbackState(), requested: null, last: t });
        refresh();
    }
    function updateAudio(a, s = {}) {
        if (a !== audio.active)
            return;
        const changed = (current === null || current === void 0 ? void 0 : current.id) !== a.id;
        if (s.nativeSession) {
            if (stage.enabled)
                stage.set(false);
            if (changed && s.direction)
                direction = s.direction;
            if (Array.isArray(s.historyIds) && Array.isArray(s.forwardIds)) {
                historyIds = s.historyIds;
                forwardIds = s.forwardIds;
            }
            if (changed) {
                state.last = a.track;
                queueVersion++;
                save({ last: a.track, historyIds, forwardIds, requested: null });
            }
        }
        if (current && current.id === a.id && (current.title !== a.track.title || $('title').textContent !== nfc(a.track.title))) {
            Object.assign(current, a.track);
            $('title').textContent = nfc(current.title);
            $('artist').textContent = nfc(current.author || 'YouTube');
            if (fav[a.id])
                fav[a.id] = { ...current };
            save({ last: current, ...(fav[current.id] ? { fav } : {}) });
        }
        refresh();
    }
    function fallback(a) {
        if (a !== audio.active)
            return;
        if (a.fromVideo || document.hidden) {
            a.paused = true;
            stage.set(false);
            refresh();
            if (!document.hidden)
                notice('Không có luồng phát nền. Bấm Video để tiếp tục từ vị trí đã lưu.');
            return;
        }
        if (engine === 'exo') {
            a.paused = true;
            notice('ExoPlayer chưa phát được. Chọn Tự động hoặc WebView trong Cài đặt.');
            refresh();
            return;
        }
        const now = Date.now(), recent = state.lastFallback;
        if (fallbackId === a.id || ((recent === null || recent === void 0 ? void 0 : recent.id) === a.id && now >= recent.at && now - recent.at < 30000)) {
            a.paused = true;
            refresh();
            notice('Chưa phát được. Chạm Phát để thử lại hoặc chọn Video.');
            return;
        }
        fallbackId = a.id;
        state.lastFallback = { id: a.id, at: now };
        audio.fallback();
        notice('Đang chuyển sang WebView…');
        toWeb(a.track, a.ms, a.paused, false);
    }
    function toWeb(t, ms, paused, video) {
        audio.stop();
        webKey = '';
        state.last = t;
        Lite.watch(t, ms, paused, durationFor(t), video, quality);
        stage.set(video);
        save({ ...playbackState(), requested: null, last: t, ...(fallbackId === t.id ? { lastFallback: state.lastFallback } : {}) });
        refresh();
        publishVideo();
    }
    function notice(text) {
        $('notice').textContent = text;
        $('notice').hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => $('notice').hidden = true, text.length > 38 ? 3000 : 1550);
    }
    const pad = n => String(n).padStart(2, '0');
    function theme() {
        const d = new Date(), now = pad(d.getHours()) + ':' + pad(d.getMinutes());
        const { dusk, dawn } = prefs;
        const manual = !prefs.auto || Date.now() < prefs.until;
        const night = manual ? prefs.dark : (dusk > dawn ? now >= dusk || now < dawn : now >= dusk && now < dawn);
        root.classList.toggle('dark', night);
        const themeIcon = night ? 'sun' : 'moon';
        if ($('themeBtn').dataset.i !== themeIcon) {
            $('themeBtn').dataset.i = themeIcon;
            $('themeBtn').innerHTML = icon(themeIcon);
        }
        $('note').textContent = !prefs.auto ? 'Đang dùng chế độ thủ công.' : manual ? 'Giữ lựa chọn đến mốc hẹn tiếp theo.' : 'Tự động lặp lại mỗi ngày.';
    }
    $('themeBtn').onclick = () => {
        prefs.dark = !root.classList.contains('dark');
        prefs.until = !prefs.auto ? 0 : Math.min(...[prefs.dusk, prefs.dawn].map(time => {
            let d = new Date();
            d.setHours(...time.split(':').map(Number), 0, 0);
            if (+d <= Date.now())
                d.setDate(d.getDate() + 1);
            return +d;
        }));
        save({ theme: prefs });
        theme();
    };
    for (const name of ['dusk', 'dawn', 'auto']) {
        const input = $(name), prop = name === 'auto' ? 'checked' : 'value';
        input[prop] = prefs[name];
        input.onchange = () => {
            if (!$('dawn').value || !$('dusk').value || $('dawn').value === $('dusk').value) {
                input[prop] = prefs[name];
                notice('Chọn hai giờ khác nhau.');
                return;
            }
            prefs.dark = root.classList.contains('dark');
            prefs[name] = input[prop];
            prefs.until = 0;
            save({ theme: prefs });
            theme();
        };
    }
    theme();
    setInterval(() => { if (prefs.auto && !document.hidden)
        theme(); }, 15000);
    let connected = null, loginChecked = false;
    const loginPending = !!state.loginAt && Date.now() - state.loginAt < 5 * 60 * 1000;
    function updateAccount() {
        const value = Page.session(document);
        if (value === null && document.readyState === 'loading')
            return;
        if (loginChecked && (value === null || value === connected))
            return;
        const previous = connected;
        connected = value;
        loginChecked = true;
        $('google').classList.toggle('connected', value === true);
        $('google').innerHTML = value === true ? '<b>✓</b> Đã kết nối' : '<b>G</b> Kết nối';
        $('google').setAttribute('aria-label', value === true ? 'Đã kết nối YouTube' : 'Kết nối Google');
        if (value === true && (previous === false || loginPending)) {
            notice('Đã kết nối tài khoản YouTube.');
            save({ loginAt: 0 });
        }
        if (panel === 'google')
            show('google');
    }
    function info(msg) {
        const p = document.createElement('p');
        p.textContent = msg;
        $('rows').appendChild(p);
    }
    function action(label, fn) {
        const b = document.createElement('button');
        b.className = 'action';
        b.textContent = label;
        b.onclick = fn;
        $('actions').appendChild(b);
    }
    function thumbnail(img, id, ribbon = false) {
        if (img.dataset.track === id)
            return;
        const base = 'https://i.ytimg.com/vi/' + id + '/';
        img.dataset.track = id;
        img.hidden = false;
        img.onerror = () => {
            if (img.dataset.track !== id)
                return;
            if (img.hasAttribute('srcset'))
                img.removeAttribute('srcset');
            else
                img.hidden = true;
        };
        img.sizes = ribbon ? '24vw' : '(min-width:535px) and (min-aspect-ratio:1/1) min(16vw, 210px), min(29vw, 210px)';
        img.srcset = base + 'mqdefault.jpg 320w, ' + base + 'hqdefault.jpg 480w';
        img.src = base + 'mqdefault.jpg';
    }
    function ribbon(track) {
        const visible = track && !wide.matches && !panel;
        $('upnext').hidden = !visible;
        $('nextTitle').textContent = visible ? nfc(track.title) : '';
        $('nextTime').textContent = visible ? track.duration || '' : '';
        if (visible) {
            thumbnail($('nextArt'), track.id, true);
            $('upnext').onclick = () => play(track, queue, source);
        }
        else
            $('upnext').onclick = null;
    }
    const aside = shadow.querySelector('aside');
    let list = null, frame = 0, rendered = false, delayed = null, morePage = null;
    function renderWindow() {
        frame = 0;
        if (!list)
            return;
        const { box, count, at, fn, remove } = list;
        const h = count > 12 ? Math.round(Math.max(104, Math.min(168, innerWidth * .12))) : 0;
        let first = 0, end = count;
        if (h) {
            const y = aside.getBoundingClientRect().top - box.getBoundingClientRect().top;
            first = Math.max(0, Math.floor(y / h) - 3);
            end = Math.min(count, first + Math.ceil(aside.clientHeight / h) + 7);
            box.style.height = count * h + 'px';
        }
        if (list.first === first && list.end === end && list.h === h)
            return;
        Object.assign(list, { first, end, h });
        const old = list.nodes, now = new Map();
        for (let i = first; i < end; i++) {
            const t = at(i), key = (t.list ? 'list:' : 'track:') + t.id;
            let line = old.get(key);
            if (!line || line.track !== t || now.has(key)) {
                line = document.createElement('div');
                line.className = 'row';
                line.track = t;
                const b = document.createElement('button');
                b.className = 'item';
                if (t.list)
                    b.innerHTML = icon('list');
                else if (LT.vid(t.id)) {
                    const img = document.createElement('img');
                    img.alt = '';
                    img.loading = 'lazy';
                    img.decoding = 'async';
                    thumbnail(img, t.id);
                    b.appendChild(img);
                }
                const span = document.createElement('span'), title = document.createElement('b'), author = document.createElement('small');
                span.append(title, author);
                b.appendChild(span);
                if (t.duration) {
                    const time = document.createElement('time');
                    time.textContent = t.duration;
                    b.appendChild(time);
                }
                line.appendChild(b);
                if (remove) {
                    const x = document.createElement('button');
                    x.innerHTML = icon('close');
                    x.setAttribute('aria-label', 'Bỏ ghim ' + t.title);
                    x.onclick = () => remove(t);
                    line.appendChild(x);
                }
            }
            const b = line.firstElementChild, span = b.querySelector('span');
            if (span.firstChild.textContent !== nfc(t.title))
                span.firstChild.textContent = nfc(t.title);
            if (span.lastChild.textContent !== nfc(t.author))
                span.lastChild.textContent = nfc(t.author);
            b.onclick = () => fn(t);
            if (h) {
                line.style.top = i * h + 'px';
                line.style.height = h + 'px';
            }
            now.set(now.has(key) ? key + ':' + i : key, line);
        }
        for (const [k, line] of old)
            if (now.get(k) !== line)
                line.remove();
        let cursor = box.firstChild;
        for (const line of now.values()) {
            if (cursor !== line)
                box.insertBefore(line, cursor);
            cursor = line.nextSibling;
        }
        list.nodes = now;
    }
    function scheduleWindow() {
        if (list && !frame)
            frame = requestAnimationFrame(renderWindow);
    }
    aside.addEventListener('scroll', scheduleWindow, { passive: true });
    new ResizeObserver(scheduleWindow).observe(aside);
    function rows(items, fn, remove, offset = 0, count = items.length) {
        const box = (list === null || list === void 0 ? void 0 : list.box) || document.createElement('div');
        box.className = count > 12 ? 'window' : '';
        if (count <= 12)
            box.style.height = '';
        if (!box.parentNode)
            $('rows').appendChild(box);
        const nodes = (list === null || list === void 0 ? void 0 : list.nodes) || new Map();
        list = { box, count, at: i => items[(i + offset) % items.length], fn, remove, nodes };
        renderWindow();
    }
    function show(mode = '', title) {
        var _a;
        rendered = true;
        if (mode || panel || root.classList.contains('open') || !wide.matches || queue.length < 2 || !(list === null || list === void 0 ? void 0 : list.count)) {
            list = null;
            $('rows').replaceChildren();
        }
        operation++;
        panel = mode;
        if (mode)
            ribbon(null);
        if (mode !== 'results')
            delayed = null;
        root.classList.toggle('open', !!mode);
        $('heading').textContent = nfc(title) || ({ library: 'Danh sách phát', search: 'Tìm kiếm', settings: 'Cài đặt', google: 'Kết nối Google', queue: 'Hàng chờ' }[mode] || 'Tiếp theo');
        $('close').hidden = !mode;
        $('settings').hidden = mode !== 'settings';
        $('browse').hidden = mode === 'settings';
        $('actions').replaceChildren();
        $('form').hidden = mode !== 'library' && mode !== 'search';
        $('query').value = '';
        $('query').placeholder = mode === 'library' ? 'Link playlist hoặc @tênkênh' : 'Tên bài, ca sĩ hoặc link YouTube';
        aside.scrollTop = 0;
        $('player').inert = !!mode && !wide.matches;
        stage.sync();
        if (mode === 'search') {
            action('Tìm trên trang YouTube', () => web('/results?search_query=' + encodeURIComponent($('query').value)));
            $('query').focus();
        }
        else if (mode === 'google') {
            if (connected === true) {
                $('heading').textContent = 'Tài khoản YouTube';
                info('Đã kết nối. Bạn có thể mở danh sách phát của mình.');
            }
            else {
                info(connected === false ? 'Chưa đăng nhập YouTube.' : 'Chưa xác nhận được trạng thái đăng nhập. Bạn có thể kiểm tra trong thư viện YouTube.');
                action('Đăng nhập trên YouTube', async () => {
                    await save({ loginAt: Date.now() });
                    web('/signin?next=%2Ffeed%2Fplaylists');
                });
            }
            action('Đọc playlist tài khoản', () => lookup('library', ''));
            action('Mở thư viện YouTube', () => web('/feed/playlists'));
        }
        else if (mode === 'library') {
            action('Hàng chờ · ' + queue.length, () => show('queue'));
            action('Yêu thích · ' + Object.keys(fav).length, () => {
                show('results', 'Yêu thích');
                const items = Object.values(fav);
                if (!items.length)
                    info('Bấm trái tim trên bài đang phát để lưu tại máy.');
                rows(items, t => play(t, items, '', true));
            });
            action('Playlist tài khoản', () => lookup('library', ''));
            const saved = Object.values(pins);
            if (saved.length)
                info('Đã ghim · Chạm để mở');
            else
                info('Dán liên kết vào ô trên hoặc chia sẻ playlist từ ứng dụng YouTube sang LingTube.');
            rows(saved.map(p => ({ id: p.id, title: p.title, list: true, author: p.rows.length + ' bài đã lưu' })), t => { var _a; return lookup('playlist', t.id, (_a = pins[t.id]) === null || _a === void 0 ? void 0 : _a.seed); }, t => { delete pins[t.id]; save({ pins }); show('library'); });
        }
        else if (!mode || mode === 'queue') {
            const id = videoId() || (current === null || current === void 0 ? void 0 : current.id) || ((_a = state.last) === null || _a === void 0 ? void 0 : _a.id);
            const i = queue.findIndex(t => t.id === id);
            if (!mode) {
                ribbon(queue.length > 1 || i === -1 ? queue[(i + 1) % queue.length] : null);
                if (!wide.matches)
                    return;
            }
            const count = queue.length - (!mode && i >= 0 ? 1 : 0);
            if (!count) {
                info('Chọn một bài hoặc mở playlist để bắt đầu.');
                action('Tìm trên YouTube', () => show('search'));
                action('Thêm playlist', () => show('library'));
            }
            rows(queue, t => play(t, queue, source), null, mode ? 0 : i + 1, count);
        }
    }
    function web(path) {
        Lite.send('open', { path: path || (videoId() ? '/watch?v=' + videoId() : '/') });
    }
    $('return').onclick = () => { root.classList.remove('web'); show(); refresh(); updateAccount(); };
    $('native').onclick = () => web();
    const native = msg => browser.runtime.sendNativeMessage('lingtube', msg).catch(() => notice('Không kết nối được với Android.'));
    $('outside').onclick = () => native('external');
    $('ubo').onclick = () => native('blocker');
    $('close').onclick = () => show();
    for (const [id, mode] of [['google', 'google'], ['libraryBtn', 'library'], ['searchBtn', 'search'], ['settingsBtn', 'settings']])
        $(id).onclick = () => {
            if (mode === 'google') {
                if (connected || !Lite.online)
                    lookup('library', '');
                else
                    connect();
                return;
            }
            show(panel === mode ? '' : mode);
        };
    $('video').onclick = () => {
        var _a, _b;
        if (!videoId() && !current) {
            notice('Chọn một bài để xem video.');
            return;
        }
        if (audio.active) {
            const a = audio.active;
            toWeb(a.track, a.ms, a.phase === 'failed' ? false : a.paused, true);
            return;
        }
        if (!stage.enabled && Lite.stream && current) {
            toWeb(current, Math.round(1000 * Lite.stream.currentTime), Lite.stream.paused, true);
            return;
        }
        if (stage.enabled && ((_a = Lite.stream) === null || _a === void 0 ? void 0 : _a.nativeVideo) && !useNative() && current) {
            toWeb(current, Math.round(1000 * Lite.stream.currentTime), Lite.stream.paused, false);
            return;
        }
        if (stage.enabled && useNative() && current && (((_b = Lite.stream) === null || _b === void 0 ? void 0 : _b.nativeVideo) || current.id !== fallbackId)) {
            const m = media();
            startAudio(current, Math.round(((m === null || m === void 0 ? void 0 : m.currentTime) || 0) * 1000), !!(m === null || m === void 0 ? void 0 : m.paused));
            return;
        }
        stage.set(!stage.enabled);
        if (stage.enabled && !videoId())
            play(current, queue, source);
        else if (stage.enabled && !media())
            notice('Đang chờ hình ảnh từ YouTube…');
    };
    wide.onchange = () => { if (!panel)
        show();
    else
        $('player').inert = !wide.matches; };
    async function read(kind, key, seed = '') {
        let timeout;
        try {
            const result = await Promise.race([
                browser.runtime.sendMessage({ action: 'read', kind, key, seed, path: LT.path(kind, key, seed) }),
                new Promise(resolve => { timeout = setTimeout(() => resolve(null), 21500); })
            ]);
            return result || { error: 'Không nhận được dữ liệu từ YouTube.' };
        }
        catch (_a) {
            return { error: 'Không kết nối được với YouTube.' };
        }
        finally {
            clearTimeout(timeout);
        }
    }
    function single(key) {
        const t = queue.find(item => item.id === key) || fav[key] || { id: key, title: 'YouTube', author: '' };
        show('results', 'Một video');
        const items = original.some(item => item.id === key) ? original : [...original, t];
        action('Phát ngay', () => play(t, items));
        action('Thêm vào hàng chờ', async () => {
            updateList(items, videoId(), true);
            source = '';
            await save(queueState());
            show('queue');
        });
        info('Đây là liên kết một video (' + key + '). Để thêm cả playlist, mở danh sách phát trên YouTube rồi chọn Chia sẻ ngay dưới tên danh sách.');
    }
    function connect() { save({ loginAt: Date.now() }); web('/signin?next=%2Ffeed%2Fplaylists'); }
    async function lookup(kind, key, seed = '', force = false) {
        var _a, _b, _c;
        if (kind === 'video') {
            if (panel === 'library' || !panel)
                single(key);
            else
                play({ id: key, title: 'YouTube', author: '' }, [{ id: key, title: 'YouTube', author: '' }]);
            return;
        }
        show('results', ({ library: 'Playlist tài khoản', playlist: 'Danh sách phát', channel: key, search: 'Kết quả' })[kind]);
        const token = operation, cache = kind === 'playlist' && Object.hasOwn(pins, key) ? pins[key] : null;
        const local = cache === null || cache === void 0 ? void 0 : cache.local;
        function display(result, fresh) {
            if (operation !== token)
                return;
            $('rows').replaceChildren();
            $('actions').replaceChildren();
            const items = (result === null || result === void 0 ? void 0 : result.rows) || [];
            if (!items.length) {
                info((result === null || result === void 0 ? void 0 : result.error) || 'Chưa tìm thấy nội dung khả dụng.');
                if (kind === 'library' || kind === 'playlist')
                    action('Kết nối Google', connect);
                action('Thử lại', () => lookup(kind, key, seed, true));
                return;
            }
            if (kind === 'playlist') {
                const title = result.title || (cache === null || cache === void 0 ? void 0 : cache.title) || 'Playlist ' + key;
                $('heading').textContent = nfc(title);
                const pin = () => { pins[key] = { id: key, title, rows: items, seed }; save({ pins }); };
                if (fresh && pins[key] && (!result.more || items.length >= pins[key].rows.length))
                    pin();
                action('Phát từ đầu · ' + items.length + ' bài', () => play(items[0], items, key));
                if (!pins[key])
                    action('Ghim danh sách', () => { pin(); notice('Đã ghim'); show('library'); });
                else if (!local)
                    action('Làm mới', () => lookup(kind, key, seed, true));
            }
            if (result.more)
                info('Đang tải thêm bài…');
            rows(items, t => t.list ? lookup('playlist', t.id) : play(t, items, kind === 'playlist' ? key : ''));
        }
        if (cache)
            display(cache, false);
        if (local)
            return;
        if (kind === 'library' && ((_b = (_a = state.libraryCache) === null || _a === void 0 ? void 0 : _a.rows) === null || _b === void 0 ? void 0 : _b.length) && Lite.account)
            display(state.libraryCache, false);
        if (!Lite.online) {
            delayed = { token, kind, key, seed };
            info('Đang chờ kết nối mạng…');
            return;
        }
        if (!cache)
            info('Đang tải…');
        const data = await read(kind, key, seed);
        if (operation !== token)
            return;
        if ((_c = data === null || data === void 0 ? void 0 : data.rows) === null || _c === void 0 ? void 0 : _c.length) {
            if (kind === 'library') {
                state.libraryCache = data;
                save({ libraryCache: data });
            }
            if (!cache || !data.more || data.rows.length >= cache.rows.length)
                display(data, true);
            if (data.more)
                morePage = { id: data.job, display, key };
        }
        else if (!cache)
            display(data, false);
        else if (force)
            notice('Chưa cập nhật được. Đang dùng bản lưu.');
    }
    Lite.on('more', data => {
        var _a;
        if (data.job !== (morePage === null || morePage === void 0 ? void 0 : morePage.id) || !((_a = data.rows) === null || _a === void 0 ? void 0 : _a.length))
            return;
        const { display, key } = morePage;
        if (!data.partial || !pins[key] || data.rows.length >= pins[key].rows.length) {
            if (pins[key]) {
                pins[key].rows = data.rows;
                save({ pins });
            }
            if (source === key) {
                updateList(data.rows, videoId(), true);
                save(queueState());
                if (!panel)
                    show();
            }
            display(data, true);
        }
        morePage = null;
    });
    $('form').onsubmit = e => {
        e.preventDefault();
        const q = $('query').value.trim();
        if (!q)
            return;
        const link = LT.link(q);
        if (link)
            lookup(link.kind, link.key, link.seed);
        else if (panel === 'library')
            notice('Nhập @tênkênh hoặc liên kết playlist YouTube.');
        else
            lookup('search', q);
    };
    async function play(t, items, playlist = '', restart = false, stepped = false) {
        if (!LT.vid(t === null || t === void 0 ? void 0 : t.id)) {
            notice('Không đọc được mã video.');
            return;
        }
        if (!stepped)
            direction = 1;
        if (items !== queue)
            updateList(items, t.id);
        else if (!stepped && videoId() && videoId() !== t.id) {
            historyIds = historyIds.concat(videoId()).slice(-300);
            forwardIds = [];
        }
        queueVersion++;
        source = playlist;
        fallbackId = '';
        if (!stage.enabled && useNative()) {
            root.classList.remove('web');
            const redraw = t.id === lastId;
            panel = '';
            startAudio(t, 0, false);
            if (redraw)
                show();
            return;
        }
        show();
        toWeb(t, 0, false, stage.enabled);
    }
    function step(delta) {
        const id = videoId() || (current === null || current === void 0 ? void 0 : current.id);
        const i = queue.findIndex(t => t.id === id);
        if (queue.length > 1 && i >= 0) {
            direction = delta;
            const trail = delta < 0 ? historyIds : forwardIds;
            let target;
            if (shuffle)
                while (trail.length && !target) {
                    const prior = trail.pop();
                    target = queue.find(t => t.id === prior && prior !== id);
                }
            if (delta < 0)
                forwardIds = forwardIds.concat(id).slice(-300);
            else
                historyIds = historyIds.concat(id).slice(-300);
            play(target || queue[(i + delta + queue.length) % queue.length], queue, source, false, true);
            return;
        }
        if (!id && queue.length) {
            play(queue[delta > 0 ? 0 : queue.length - 1], queue, source);
            return;
        }
        if (audio.active) {
            if (delta < 0)
                audio.active.currentTime = 0;
            else
                notice('Không có bài tiếp theo trong hàng chờ.');
            return;
        }
        if (videoId()) {
            if (delta < 0 && media()) {
                media().currentTime = 0;
                notice('Đã trở về đầu bài.');
                return;
            }
            if (delta > 0 && Lite.stream) {
                const key = Lite.stream.key;
                Lite.ask('related', { key }, 2800).then(data => {
                    var _a;
                    if (((_a = Lite.stream) === null || _a === void 0 ? void 0 : _a.key) !== key)
                        return;
                    const available = ((data === null || data === void 0 ? void 0 : data.rows) || []).filter(t => LT.vid(t.id) && t.id !== id);
                    if (available.length)
                        play(available[0], [current, ...available]);
                    else
                        notice('Không có bài tiếp theo trong hàng chờ.');
                });
                return;
            }
        }
        notice(delta > 0 ? 'Không có bài tiếp theo trong hàng chờ.' : 'Chưa có bài trước.');
    }
    $('shuffle').onclick = () => {
        shuffle = !shuffle;
        queue = order(original, videoId() || (current === null || current === void 0 ? void 0 : current.id));
        queueVersion++;
        if (!shuffle) {
            historyIds = [];
            forwardIds = [];
        }
        $('shuffle').setAttribute('aria-pressed', String(shuffle));
        save(queueState());
        audio.syncQueue();
        if (Lite.stream)
            publishVideo();
        if (!panel || panel === 'queue')
            show(panel);
        notice(shuffle ? 'Đã bật trộn bài.' : 'Đã khôi phục thứ tự gốc.');
    };
    $('prev').onclick = () => step(-1);
    $('next').onclick = () => step(1);
    $('heart').onclick = () => {
        if (videoId() !== lastId)
            refresh();
        if (!current) {
            notice('Chọn bài trước khi thêm vào Yêu thích.');
            return;
        }
        if (fav[current.id])
            delete fav[current.id];
        else
            fav[current.id] = { id: current.id, title: current.title, author: current.author };
        save({ fav });
        $('heart').classList.toggle('active', !!fav[current.id]);
        notice(fav[current.id] ? 'Đã thêm vào Yêu thích.' : 'Đã bỏ khỏi Yêu thích.');
    };
    $('cover').onclick = () => { if (stage.enabled) {
        if (!stage.large)
            stage.expand();
    }
    else if (current)
        $('play').click();
    else
        show('search'); };
    $('play').onclick = () => {
        const m = media();
        if (!videoId()) {
            if (current)
                play(current, queue, source);
            else
                show('search');
            return;
        }
        if (!m) {
            notice('Đang tải…');
            return;
        }
        if (audio.active && (audio.active.ended || ['expired', 'failed'].includes(audio.active.phase))) {
            startAudio(current, audio.active.ended ? 0 : audio.active.ms, false);
            return;
        }
        if (m.error && current) {
            toWeb(current, Math.round(1000 * (m.currentTime || 0)), false, stage.enabled);
            return;
        }
        if (m.paused || m.ended) {
            if (m.ended)
                m.currentTime = 0;
            m.play().catch(() => notice('Bấm phát trong Cài đặt → Mở trang YouTube.'));
        }
        else
            m.pause();
    };
    const clock = sec => Math.floor(sec / 60) + ':' + pad(Math.floor(sec % 60));
    function drawProgress() {
        const bar = $('progress');
        bar.style.setProperty('--pct', (100 * Number(bar.value) / (Number(bar.max) || 1)).toFixed(2) + '%');
    }
    $('progress').oninput = () => { seeking = true; drawProgress(); $('elapsed').textContent = clock(+$('progress').value); };
    $('progress').onchange = () => { if (media())
        media().currentTime = Number($('progress').value); seeking = false; };
    $('progress').onpointercancel = () => seeking = false;
    function ended() {
        if (queue.length > 1 && queue.some(t => t.id === videoId()) && (audio.active || !document.querySelector('.ad-showing')))
            step(1);
    }
    function refresh() {
        var _a, _b, _c;
        updateEq();
        if (!host.isConnected)
            document.documentElement.appendChild(host);
        const id = videoId();
        const m = id ? media() : null;
        if (!id && !root.classList.contains('web')) {
            const preview = media();
            if (preview && !preview.paused)
                preview.pause();
        }
        if (seenMedia !== m) {
            seenMedia === null || seenMedia === void 0 ? void 0 : seenMedia.removeEventListener('ended', ended);
            seenMedia = m;
            m === null || m === void 0 ? void 0 : m.addEventListener('ended', ended);
        }
        if (lastId !== id || (!current && state.last)) {
            lastId = id;
            current = ((_a = audio.active) === null || _a === void 0 ? void 0 : _a.track) || (id && LT.vid(id) ? queue.find(t => t.id === id) || (((_b = state.last) === null || _b === void 0 ? void 0 : _b.id) === id ? state.last : { id, title: 'YouTube', author: '' }) : state.last);
            ambience.load((current === null || current === void 0 ? void 0 : current.id) || '', direction);
            if (current) {
                $('title').textContent = nfc(current.title);
                $('artist').textContent = nfc(current.author || 'YouTube');
                $('heart').classList.toggle('active', !!fav[current.id]);
            }
            else {
                $('title').textContent = 'Chọn bài để nghe';
                $('artist').textContent = 'Tìm kiếm hoặc thêm danh sách phát';
                $('heart').classList.remove('active');
            }
            if (!panel)
                show();
        }
        if (!audio.active && id && current && current.title === 'YouTube') {
            const title = (_c = Lite.stream) === null || _c === void 0 ? void 0 : _c.title;
            if (title && title !== 'YouTube' && title !== 'Home') {
                $('title').textContent = current.title = nfc(title);
                if (fav[id])
                    fav[id].title = title;
                save({ last: current, ...(fav[current.id] ? { fav } : {}) });
            }
        }
        stage.sync();
        const detail = (m === null || m === void 0 ? void 0 : m.videoHeight) ? ' · ' + m.videoWidth + ' × ' + m.videoHeight : '';
        const a = audio.active;
        const format = (a === null || a === void 0 ? void 0 : a.phase) === 'waiting' ? 'Đang chờ kết nối…' : (a === null || a === void 0 ? void 0 : a.phase) === 'expired' ? 'Đã tạm dừng · Chạm Phát để tiếp tục' : (a === null || a === void 0 ? void 0 : a.phase) === 'loading' ? (a.reconnecting ? 'Đang kết nối lại…' : 'Đang tải âm thanh…') : (a === null || a === void 0 ? void 0 : a.phase) === 'failed' ? 'Không có luồng phù hợp' :
            [a === null || a === void 0 ? void 0 : a.codec, (a === null || a === void 0 ? void 0 : a.rate) > 0 ? '≈ ' + a.rate + ' kbps' : ''].filter(Boolean).join(' · ') || 'Chỉ âm thanh';
        const audioInfo = (m === null || m === void 0 ? void 0 : m.nativeVideo) ? 'ExoPlayer · Video ' + (m.hd ? 'HD' : 'SD') + detail : a ? 'ExoPlayer · ' + format + (a.phase === 'ready' && a.codec ? ' · Chỉ âm thanh' : '') : 'WebView' + (id && id === fallbackId ? ' dự phòng' : '') + detail + ' · ' + (id ? 'YouTube tự chọn âm thanh. Chưa xác định bitrate.' : 'Chưa phát bài nào.');
        const sub = nfc(a ? ((current === null || current === void 0 ? void 0 : current.author) && a.phase === 'ready' && a.codec ? current.author + ' · ' + format : format) : (m === null || m === void 0 ? void 0 : m.error) ? 'Chưa phát được · Chạm Phát để thử lại' : m && !m.readyState ? (Lite.online ? 'Đang tải…' : 'Đang chờ kết nối…') : (current === null || current === void 0 ? void 0 : current.author) || 'YouTube');
        if (current && $('artist').textContent !== sub)
            $('artist').textContent = sub;
        if ($('streamInfo').textContent !== audioInfo)
            $('streamInfo').textContent = audioInfo;
        const status = m && !m.paused ? 'pause' : 'play';
        if (playerStatus !== status) {
            $('play').innerHTML = icon(status);
            $('play').setAttribute('aria-label', status === 'play' ? 'Phát' : 'Tạm dừng');
            playerStatus = status;
        }
        const sec = Math.max(0, Number(m === null || m === void 0 ? void 0 : m.currentTime) || 0);
        if (id !== timingId) {
            timingId = id;
            knownSeconds = 0;
            lastPos = -1;
            if (id && (current === null || current === void 0 ? void 0 : current.id) === id)
                knownSeconds = durationFor(current);
        }
        if ((m === null || m === void 0 ? void 0 : m.duration) > 0 && Number.isFinite(m.duration))
            knownSeconds = m.duration;
        const dur = (m === null || m === void 0 ? void 0 : m.duration) === Infinity ? Infinity : knownSeconds >= sec ? knownSeconds : 0;
        if (!seeking && (lastPos !== sec || Number($('progress').max) !== (Number.isFinite(dur) && dur > 0 ? dur : 1))) {
            const valid = Number.isFinite(dur) && dur > 0;
            const length = valid ? clock(dur) : dur === Infinity ? 'Trực tiếp' : id ? '–:––' : '0:00';
            if ($('progress').disabled === valid)
                $('progress').disabled = !valid;
            if (Number($('progress').max) !== (valid ? dur : 1))
                $('progress').max = valid ? dur : 1;
            $('progress').value = valid ? sec : 0;
            if ($('elapsed').textContent !== clock(sec))
                $('elapsed').textContent = clock(sec);
            if ($('duration').textContent !== length)
                $('duration').textContent = length;
            drawProgress();
            lastPos = sec;
        }
    }
    async function syncPins() {
        var _a, _b;
        const snapshot = queueVersion, id = source;
        if (panel || document.hidden || Lite.stream || !id || !Lite.online || ((_a = pins[id]) === null || _a === void 0 ? void 0 : _a.local) || !Object.hasOwn(pins, id))
            return;
        const data = await read('playlist', id, pins[id].seed);
        if ((data === null || data === void 0 ? void 0 : data.more) || !((_b = data === null || data === void 0 ? void 0 : data.rows) === null || _b === void 0 ? void 0 : _b.length) || !Object.hasOwn(pins, id) || source !== id || snapshot !== queueVersion)
            return;
        pins[id] = { ...pins[id], title: data.title || pins[id].title, rows: data.rows };
        updateList(data.rows, videoId(), true);
        await save({ pins, ...queueState(), synced: Date.now(), syncedId: id });
        if (!panel)
            show();
    }
    let webKey = '', webVersion = -1, webToken = '';
    function publishVideo() {
        var _a, _b;
        if (document.hidden || audio.active)
            return;
        const m = Page.media(document), id = Page.videoId();
        if (!m || !LT.vid(id) || root.classList.contains('web') || document.querySelector('.ad-showing')) {
            if (webKey) {
                webKey = '';
                audio.web({ id: '' });
            }
            return;
        }
        const full = webKey !== id || webVersion !== queueVersion;
        if (webKey !== id)
            webToken = 'video_' + Date.now().toString(36);
        webKey = id;
        webVersion = queueVersion;
        audio.web({ id, key: m.key, buffering: !m.readyState, token: webToken, quality, title: (_a = current === null || current === void 0 ? void 0 : current.title) === null || _a === void 0 ? void 0 : _a.slice(0, 300), author: (_b = current === null || current === void 0 ? void 0 : current.author) === null || _b === void 0 ? void 0 : _b.slice(0, 150),
            ms: Math.round(1000 * (m.currentTime || 0)), duration: Number.isFinite(m.duration) ? Math.round(m.duration * 1000) : 0,
            paused: m.paused || m.ended, ...(full ? queueInfo() : {}) });
    }
    async function reconnect() {
        if (document.hidden)
            return;
        await audio.attach(!Page.videoId(), quality);
        if (audio.active)
            stage.set(false);
        theme();
        refresh();
        updateAccount();
        webKey = '';
        publishVideo();
    }
    Lite.on('transport', cmd => {
        var _a;
        const m = media();
        if (cmd.key !== undefined && cmd.key !== ((_a = Lite.stream) === null || _a === void 0 ? void 0 : _a.key))
            return;
        switch (cmd.op) {
            case 'prev':
                step(-1);
                break;
            case 'next':
                step(1);
                break;
            case 'item':
                if (queue[cmd.value])
                    play(queue[cmd.value], queue, source);
                break;
            case 'toggle':
                $('play').click();
                break;
            case 'play':
                if (!m || m.paused || m.ended)
                    $('play').click();
                break;
            case 'pause':
                if (m && !m.paused)
                    m.pause();
                break;
            case 'seek':
                if (m)
                    m.currentTime = cmd.value / 1000;
                break;
            case 'stop':
                Lite.stop();
                stage.set(false);
                refresh();
                return;
        }
        if (Lite.stream) {
            refresh();
            publishVideo();
        }
    });
    Lite.on('update', () => { refresh(); publishVideo(); });
    Lite.on('account', value => {
        Lite.account = value;
        if (!value && state.libraryCache) {
            state.libraryCache = null;
            save({ libraryCache: null });
        }
        updateAccount();
    });
    Lite.on('login', () => lookup('library', ''));
    Lite.on('notice', notice);
    Lite.on('network', value => {
        const was = Lite.online;
        Lite.online = value;
        if (was !== value)
            refresh();
        if (value && !was && current && $('photo').hidden)
            ambience.retry();
        if (value && delayed) {
            const d = delayed;
            delayed = null;
            if (d.token === operation)
                lookup(d.kind, d.key, d.seed);
        }
    });
    Lite.on('resume', handed => {
        if (handed) {
            Lite.stop();
            stage.set(false);
        }
        layout();
        reconnect();
    });
    Lite.on('ping', id => Lite.send('pong', { id }));
    Lite.on('back', () => {
        if (stage.large)
            stage.expand();
        else if (panel)
            show();
        else
            Lite.send('exit');
    });
    Lite.on('share', raw => {
        const link = LT.link(raw);
        if ((link === null || link === void 0 ? void 0 : link.kind) === 'video')
            single(link.key);
        else if (link)
            lookup(link.kind, link.key, link.seed);
        else
            notice('Không nhận ra liên kết YouTube.');
    });
    Lite.on('pick', link => lookup(link.kind, link.key, link.seed));
    refresh();
    if (!rendered)
        show();
    await initialLayout;
    await reconnect();
    Lite.send('ready');
    if (source !== state.syncedId || Date.now() - (state.synced || 0) > 1800000)
        setTimeout(syncPins, 3200);
})();
