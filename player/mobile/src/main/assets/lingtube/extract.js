(() => {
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
    const kind = INPUT;
    const login = Page.session(document);
    if (!kind)
        return { login };
    if (kind === 'related') {
        const box = document.querySelector('ytm-playlist-panel-renderer,ytd-playlist-panel-renderer,ytm-watch-next-secondary-results-renderer,#related');
        return box ? LT.anchors(box, 'search') : { rows: [] };
    }
    let best = LT.anchors(document, kind);
    for (const s of document.querySelectorAll('script:not([src])')) {
        if (!s.textContent.includes('ytInitialData'))
            continue;
        try {
            const r = LT.htmlResult(s.textContent, kind);
            if (r.rows.length > best.rows.length)
                best = r;
        }
        catch (_a) { }
    }
    return { ...best, login };
})();
