(window.__ltFilm = (() => {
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
    const LT = { vid: s => typeof s === "string" && s.length === 11 };
    const STYLES = "/* Keep the original element and its buffering, audio and event handlers. */\nhtml[data-lt-stage] body,html[data-lt-stage] body *{visibility:hidden!important}\nhtml[data-lt-stage] [data-lt-parent]{\n  transform:none!important;translate:none!important;filter:none!important;perspective:none!important;\n  clip-path:none!important;clip:auto!important;contain:none!important;will-change:auto!important;\n  overflow:visible!important;opacity:1!important;content-visibility:visible!important\n}\nhtml[data-lt-stage] body video[data-lt-film]{\n  visibility:visible!important;display:block!important;position:fixed!important;\n  inset:auto!important;top:var(--lt-y)!important;left:var(--lt-x)!important;\n  width:var(--lt-w)!important;height:var(--lt-h)!important;\n  max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;\n  pointer-events:none!important;object-fit:contain!important;object-position:center!important;\n  transform:none!important;opacity:1!important;background:black!important;\n  margin:0!important;padding:0!important;z-index:2147483645!important\n}\nhtml[data-lt-stage]{--lt-x:0;--lt-y:0;--lt-w:100vw;--lt-h:100vh;background:black!important;overflow:hidden!important}";
    return (want => {
        var _a, _b, _c;
        if (!document.body || Page.videoId() !== want.id)
            return null;
        const v = Page.media(document);
        if (!v || v.closest('.ad-showing') || document.querySelector('.ad-showing'))
            return null;
        const root = document.documentElement;
        if (!document.getElementById('lt-style')) {
            const el = document.createElement('style');
            el.id = 'lt-style';
            el.textContent = STYLES;
            root.appendChild(el);
        }
        root.setAttribute('data-lt-stage', '');
        if (!v.hasAttribute('data-lt-film')) {
            document.querySelectorAll('[data-lt-film]').forEach(el => el.removeAttribute('data-lt-film'));
            for (let p = v.parentElement; p && p !== root; p = p.parentElement)
                p.setAttribute('data-lt-parent', '');
            v.setAttribute('data-lt-film', '');
            v.playsInline = true;
        }
        if (v.readyState >= 1 && v._ltSeek !== want.seek) {
            try {
                if (Number.isFinite(v.duration) && (want.sec > 0 || want.seek > 0))
                    v.currentTime = Math.min(want.sec, v.duration);
                v._ltSeek = want.seek;
            }
            catch (_d) { }
        }
        const command = want.key + ':' + want.play + ':' + want.paused;
        if (want.paused) {
            if (!v.paused)
                v.pause();
            v._ltCommand = command;
        }
        else if (v.readyState >= 1 && v._ltCommand !== command) {
            v._ltCommand = command;
            if (v.muted)
                v.muted = false;
            if (v.volume === 0)
                v.volume = 1;
            if (v.ended && want.seek > 0 && want.sec === 0)
                v.currentTime = 0;
            if (v.paused && !v.ended)
                v.play().catch(() => { });
        }
        let frames = -1;
        try {
            frames = (_c = (_b = (_a = v.getVideoPlaybackQuality) === null || _a === void 0 ? void 0 : _a.call(v).totalVideoFrames) !== null && _b !== void 0 ? _b : v.webkitDecodedFrameCount) !== null && _c !== void 0 ? _c : -1;
        }
        catch (_e) { }
        const safe = getComputedStyle(v).visibility === 'visible' && getComputedStyle(document.body).visibility === 'hidden';
        return { key: want.key, at: v.readyState ? v.currentTime : want.sec, duration: Number.isFinite(v.duration) ? v.duration : 0,
            nativeVideo: false, frames, paused: want.paused || v.ended || v.paused, ended: v.ended, readyState: safe ? v.readyState : 0, videoWidth: v.videoWidth, videoHeight: v.videoHeight,
            login: want.checkAccount ? Page.session(document) : null, error: !!v.error, title: document.title.replace(/ - YouTube$/, '') };
    });
})())(INPUT);
