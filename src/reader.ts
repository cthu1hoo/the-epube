// @ts-check

'use strict';

const DEFAULT_FONT_SIZE = 16;
const DEFAULT_FONT_FAMILY = "Arial";
const DEFAULT_LINE_HEIGHT = 140;
const MIN_LENGTH_TO_JUSTIFY = 32; /* characters */

const LOCATION_DIVISOR = 10;
const PAGE_RESET_PROGRESS = -1;

/* eslint-disable-next-line no-unused-vars */
class ReaderClass extends AppCommon {
    _flattened_toc: any;
    loader: any;
    csrf_token = "";

    last_stored_cfi = "";

    startup_finished = false;

    open_last_read_when_displayed = true;

    hyphenate = {};

    _prevent_lastread_timeout: any;

    _prevent_lastread: any;

    cacheVersion = BUILD_CACHE_VERSION;

    cosmeticVersion = BUILD_VERSION;

    /**
     * @type {ePub.Book}
     */
    book;

    /** @type {SwipeState} */
    _swipeState = {
        active: false,
        startX: 0,
        startY: 0,
        startTime: 0,
        direction: null,
    };

    /** @type {SwipeConfig} */
    _swipeConfig = {
        minDistance: 50,           // px — minimum horizontal travel to count as swipe
        velocityThreshold: 0.3,    // px/ms — minimum swipe speed
        verticalDistanceThreshold: 80, // px — vertical movement before cancelling
    };

    constructor() {
        super();

        // @ts-expect-error TS(2304): Cannot find name 'ePub'.
        this.book = new ePub.Book();
        this.loader = new ReaderLoader();
    }

    onTouchStart(evt: any) {
        const touch = evt.touches[0] || evt.changedTouches[0];

        this._swipeState = {
            active: true,
            startX: touch.clientX,
            startY: touch.clientY,
            startTime: Date.now(),
            // @ts-expect-error TS(2322): Type 'string' is not assignable to type 'null'.
            direction: evt.target.id == "right" ? 'left' : 'right',
        };
    }

    onTouchEnd(evt: any) {
        if (!this._swipeState.active) return;

        const touch = evt.changedTouches[0] || evt.changedTouches[evt.changedTouches.length - 1];
        const deltaX = touch.clientX - this._swipeState.startX;
        const deltaTime = Date.now() - this._swipeState.startTime;

        const velocity = deltaTime > 0 ? Math.abs(deltaX) / deltaTime : 0;

        const isSwipe = Math.abs(deltaX) >= this._swipeConfig.minDistance && velocity >= this._swipeConfig.velocityThreshold;
        const isLeft = this._swipeState.direction == "left";

        const directionMatches = isLeft ? deltaX < 0 : deltaX > 0;

        if (isSwipe && directionMatches) {
            evt.preventDefault();
            evt.stopPropagation();

            if (isLeft) {
                this.nextPage();
            } else {
                this.prevPage();
            }
        }
    }

    onTouchMove(evt: any) {
        if (!this._swipeState.active) return;

        const touch = evt.touches[0] || evt.changedTouches[0];
        const deltaY = Math.abs(touch.clientY - this._swipeState.startY);

        // Cancel if too much vertical movement
        if (deltaY > this._swipeConfig.verticalDistanceThreshold) {
            this._swipeState.active = false;
            return;
        }
    }

    async init() {
        console.log('cache version, current:', this.cacheVersion, 'worker:', await this.getActiveCacheVersion());

        this.csrf_token = Cookie.get('epube_csrf_token');

        Http.setCsrfToken(this.csrf_token);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(document).on("keyup", (e: any) => {
            this.hotkeyHandler(e);
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".close_book").on("click", () => {
            this.close();
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#left").on("mouseup", () => {
            this.prevPage();
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".search_input").on("change", () => {
            this.search();
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".prev_location_btn").on("click", (evt: any) => {
            this.openPrevious(evt.target);
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#right").on("mouseup", () => {
            this.nextPage();
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#left, #right").on("touchstart", (evt: any) => {
            this.onTouchStart(evt);
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#left, #right").on("touchmove", (evt: any) => {
            this.onTouchMove(evt);
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#left, #right").on("touchend", (evt: any) => {
            this.onTouchEnd(evt);
        });

        const load_failed = await this.loader.init(this);

        console.log('[init] load failed', load_failed);

        if (!load_failed) {
            this.initSecondStage();
        } else {
            this.applyTheme();

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".loading-message").text('Resource loader failed to initialize.');
        }
    }

    // another method, maybe use this: window.matchMedia("(pointer: coarse)").matches
    // https://stackoverflow.com/questions/4817029/whats-an-optimal-or-efficient-way-to-detect-a-touch-screen-device-using-javas
    isTouchDevice() {
        return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    }

    /**
     * @param {boolean} offline
     */
    async onOfflineModeChanged(offline: any) {
        console.log('onOfflineModeChanged', offline);

        if (!offline && this.book) {
            console.log("we're online, storing lastread");

            const currentCfi = this.book.rendition.currentLocation().start.cfi;
            const currentPage = Math.round(this.book.locations.percentageFromCfi(currentCfi) * 100); // TODO wtf

            try {
                await Http.post("backend.php", { op: "storelastread", id: this.urlParam("id"), page: String(currentPage),
                    cfi: currentCfi, timestamp: String(new Date().getTime()) });
            } catch (e) {
                const err = /** @type {HttpError} */(e);
                if ((err as any).status == 401) {
                    window.location.href = "index.html";
                }
            }
        }
    }

    async initSecondStage() {

        if (typeof EpubeApp != "undefined") {
            EpubeApp.setPage("PAGE_READER");
        } else {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(window).on('online', () => {
                this.onOfflineModeChanged(false);
            });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(window).on('offline', () => {
                this.onOfflineModeChanged(true);
            });
        }

        this.applyTheme();

        // @ts-expect-error TS(2554): Expected 1 arguments, but got 0.
        const bookinfo = await localforage.getItem(this.cacheId());

        if (!bookinfo) {
            const bookId = this.urlParam("b");

            console.log('requesting bookinfo for book', bookId)

            try {
                /** @type{HttpResponse} */
                const resp = await Http.post("backend.php", {op: "list", ids: bookId });

                /** @type{BookInfo} */
                const info = resp.data['books'][0];

                if (info.has_cover) {
                    /** @type {HttpBlobResponse} */
                    const cover = await Http.blob("backend.php", {op: "cover", id: bookId});

                    await localforage.setItem(this.cacheId('cover'), cover.blob);
                }

                // @ts-expect-error TS(2554): Expected 1 arguments, but got 0.
                await localforage.setItem(this.cacheId(), info);

                console.log('bookinfo saved');

            } catch (e) {
                // @type {NetworkError}
                const err = /** @type {HttpError} */(e);

                console.error(err);

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".loading-message").html(`Unable to load book info.<br/><small>${this.escapeHtml((String)((err as any).responseText))}</small>`);
                return;
            }
        }

        console.log('trying to load book...');

        let book_data = await localforage.getItem(this.cacheId("book"));

        if (!book_data) {
            console.log("local data not found, loading from network...");

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".loading-message").html("Downloading book…");

            /** @type {HttpBlobResponse} */
            const book_resp = await Http.blob("backend.php", {op: "download", id: this.urlParam("id")});

            if (book_resp.blob) {
                book_data = book_resp.blob;

                await localforage.setItem(this.cacheId('book'), book_data);
                console.log('saved local data for book');

            } else {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".loading-message").html(`Unable to download book: ${book_resp.status}`);
                return;
            }
        }

        const fileReader = new FileReader();
        const _reader = this;

        fileReader.onload = function() {
            try {
                _reader.openBookData(this.result);
            } catch (e) {
                console.error(e);
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".loading-message").html("Unable to load book blob: " + e);
            }
        };

        fileReader.onerror = (e) => {
            console.log('filereader error', e);
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".loading-message").html("Unable to open book.<br/><small>" + this.escapeHtml(String(e)) + "</small>");
        };

        fileReader.readAsArrayBuffer(book_data);
    }

    async openBookData(book_data: any) {
        //this.book = new ePub.Book();

        try {
            await this.book.open(book_data);
        } catch (e) {
            console.error(e);
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".loading-message").html(`Unable to open book.<br/><small>${this.escapeHtml(e instanceof Error ? e.message : String(e))}</small>`);
            return;
        }

        await this.book.ready;

        console.log('book is ready');

        await this.showBookInfo(this.book);
        await this.loadLocations(this.book);

        const rendition = this.book.renderTo("reader", {
            width: '100%',
            height: '100%',
            allowScriptedContent: false,
            minSpreadWidth: 961
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".location").on('click', async () => {
            const current = Math.floor(rendition.currentLocation().start.location / LOCATION_DIVISOR);
            const total = Math.floor(this.book.locations.length() / LOCATION_DIVISOR);

            const page = prompt("Jump to location [1-" + total + "]", String(current));

            if (page)
                await rendition.display(this.book.locations._locations[parseInt(page) * LOCATION_DIVISOR]);
        });

        const enable_hyphens = await localforage.getItem("epube.enable-hyphens");

        if (enable_hyphens) {
            /* global hyphenationPatternsEnUs, hyphenationPatternsRu, createHyphenator */
// @ts-expect-error TS(2304): Cannot find name 'createHyphenator'.
(this.hyphenate as any).en = createHyphenator(hyphenationPatternsEnUs, { html: true });
            // @ts-expect-error TS(2304): Cannot find name 'createHyphenator'.
            (this.hyphenate as any).ru = createHyphenator(hyphenationPatternsRu, { html: true });
        }

        this.initRenditionHooks(this.book, rendition);
        this.initModals();
        this.initToc(this.book);

        // open first page at startup, lastread will open when it is rendered
        this.blockLastReadUpdate();
        await rendition.display();

        console.log('startup finished');
        this.startup_finished = true;
    }

    /**
     * @param {ePub.Book} book
     */
    async showBookInfo(book: any) {
        // @ts-expect-error TS(2554): Expected 1 arguments, but got 0.
        const bookinfo = await localforage.getItem(this.cacheId());

        let title;
        let author;

        if (bookinfo) {
            title = bookinfo.title;
            author = bookinfo.author_sort;
        } else {
            const metadata = book.packaging.metadata;

            title = metadata.title;
            author = metadata.creator;
        }

        document.title = title + " – " + author + " – The Epube";

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".title")
            .text(title)
            .attr("title", title + " – " + author);

        if (typeof EpubeApp != "undefined") {
            EpubeApp.setTitle(title);
            EpubeApp.showActionBar(false);
        }
    }

    /**
     * @param {ePub.Book} book
     */
    async loadLocations(book: any) {
        let locations = await localforage.getItem(this.cacheId("locations"));

        // legacy format is array of objects {cfi: ..., page: ...}
        if (locations && typeof locations[0] == "string") {
            console.log('loading local locations...');
            try {
                await book.locations.load(locations);
                return;
            } catch (e) {
                console.warn(e);
            }
        }

        if (this.isOnline()) {
            console.log("downloading locations...");

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".loading-message").html("Downloading locations…");

            try {
                /** @type {HttpTextResponse} */
                const resp = await Http.text("backend.php", {op: "getpagination", id: this.urlParam("id")});
                console.log("got locations from server");

                // if this doesn't load, we'll generate locations and save them
                try {
                    locations = JSON.parse(resp.text);
                } catch (e) {
                    console.warn(e);
                }

                if (locations && typeof locations[0] == "string") {
                    console.log('saving locations locally...');

                    await localforage.setItem(this.cacheId("locations"), locations);

                    try {
                        book.locations.load(locations);

                        return;
                    } catch (e) {
                        console.warn(e);
                    }
                }
            } catch (e) {
                console.warn('failed to fetch locations', e);
            }
        }

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".loading-message").html("Preparing locations…");

        let generate_queue_max = 0;

        locations = await book.locations.generate(100, (queue: any) => {
            if (!generate_queue_max)
                generate_queue_max = queue.length();

            // what if there's only one section or something and queue is already zero
            if (generate_queue_max > 0) {
                const queue_pct = Math.round((1 - queue.length() / generate_queue_max) * 100); // TODO un-wtf

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".loading-message").html(`Preparing locations (${queue_pct}%)…`);
            }
        });

        try {
            await Http.post("backend.php", { op: "storepagination", id: this.urlParam("id"),
                payload: JSON.stringify(locations), total: "100"});
        } catch (e) {
            console.warn('failed to store pagination', e);
        }

        await localforage.setItem(this.cacheId("locations"), locations);
    }

    /**
     * @param {ePub.Book} book
     * @param {ePub.Rendition} rendition
     */
    initRenditionHooks(book: any, rendition: any) {
        console.log('initRenditionHooks');

        book.spine.hooks.content.register((doc: any/*, section */) => {
            this.cleanupEmbeddedStyles(doc);
        });

        rendition.hooks.content.register(async (contents: any) => {

            contents.on("linkClicked", (href: any) => {
                console.log('linkClicked', href);

                this.blockLastReadUpdate();

                if (href.indexOf("://") == -1) {
                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    $(".prev_location_btn")
                        .attr("data-location-cfi", rendition.currentLocation().start.cfi)
                        .show();

                    window.requestAnimationFrame(() => {
                        this.showUI(true);
                    });
                }
            });

            contents.on("selected", async (cfiRange: any) => {
                if (this.isOnline()) {
                    const range = await book.getRange(cfiRange);

                    const selection = range.endContainer.data.substring(range.startOffset, range.endOffset);

                    console.log('selected', cfiRange, selection);

                    if (selection.match(/^[\w­]+$/)) {
                        // @ts-expect-error TS(2554): Expected 3 arguments, but got 2.
                        this.lookupWord(selection, () => {
                            if (typeof EpubeApp != "undefined")
                                EpubeApp.showActionBar(false);

                                contents.window.requestAnimationFrame(() => {
                                    contents.window.getSelection().removeAllRanges();
                                });
                        });
                    }
                }
            });

            // get our stuff from resource loader and inject into iframe content

            const match = window.location.href.match(/^.*\//);
            const base_url = match ? match[0] : window.location.href;

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(contents.document.head)
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                .append($("<style type='text/css'>")
                    .text(this.generateFontsCss(base_url)));

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(contents.document.head)
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                .append($("<style type='text/css'>")
                    .text(this.loader._res_data[base_url + 'dist/reader_iframe.min.css']));

            const theme = (await localforage.getItem("epube.theme")) || 'default';

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(contents.document).find("body")
                .attr("class", typeof EpubeApp != "undefined" ? "is-epube-app" : "")
                .addClass("theme-" + theme);

            console.log('contents', contents);

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(contents.window).on("click tap", (evt: any) => {
                if (evt.button == 0) {
                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    if ($(".modal").is(":visible"))
                        return;

                    if (typeof EpubeApp != "undefined")
                        EpubeApp.toggleActionBar();
                    else
                        this.showUI(true);
                }
            });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(contents.window).on("wheel", async (evt: any) => {
                if (await localforage.getItem("epube.enable-wheel")) {
                    if ((evt.originalEvent?.deltaY ?? 0) > 0) {
                        this.nextPage();
                    } else if ((evt.originalEvent?.deltaY ?? 0) < 0) {
                        this.prevPage();
                    }
                }
            });
        });

        rendition.on("keyup", (e: any) => {
            this.hotkeyHandler(e);
        });

        rendition.on('resized',  (/*chapter*/) => {
            console.log('rendition resized');

            this.blockLastReadUpdate();
            this.open_last_read_when_displayed = true;
        });

        rendition.on('rendered', async ( /* section */) => {
    console.log('rendition rendered');
    this.applyTheme();
    this.resizeSideColumns();
    try {
        const location = rendition.currentLocation();
        if (location.start) {
            const cur_href = book.canonical(location.start.href);
            let toc_entry = {};
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $.each(this.flattenToc(book), function (i: any, r: any) {
                if (book.spine.get(r.href).canonical == cur_href) {
                    toc_entry = r;
                    return;
                }
            });
            if (toc_entry && (toc_entry as any).label)
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".chapter_title").text(this.escapeHtml((toc_entry as any).label.trim()) + " | ");
            this.generateTocBar(book, this.flattenToc(book));
        }
    }
    catch (e) {
        console.warn(e);
    }
    if (this.open_last_read_when_displayed) {
        this.open_last_read_when_displayed = false;
        await this.openLastRead();
    }
});

        // this seems to be called a lot more than rendered
        rendition.on('displayed', function(/*chapter*/) {
            console.log('rendition displayed');
        });

        rendition.on('relocated', (/** @type {ePub.Location} */ location: any) => this.onRelocated(book, location));
    }

    initModals() {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $('#settings-modal').on('shown.bs.modal', async () => {

            const last_read = await localforage.getItem(this.cacheId("lastread"));

            if (last_read && last_read.cfi) {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".lastread_input")
                    .val(last_read.page + '%')
                    .attr('title', `[local] ${last_read.cfi}`);
            }

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".clear_last_read")
                .off("click")
                .on("click", () => {
                    this.clearLastRead();
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".open_last_read")
                .off("click")
                .on("click", () => {
                    this.openLastRead();
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".mark_as_read")
                .off("click")
                .on("click", () => {
                    this.markAsRead();
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".reset_locations")
                .off("click")
                .on("click", () => {
                    this.resetLocations();
                });

            if (navigator.onLine) {
                try {
                    /** @type {HttpResponse} */
                    const lrResp = await Http.get("backend.php", { op: "getlastread", id: this.urlParam("id") });
                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    $(".lastread_input")
                        .val(lrResp.data.page + '%')
                        .attr('title', `[remote] ${lrResp.data.cfi}`);
                } catch (e) {
                    console.warn('failed to get remote lastread', e);
                }
            }

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".font_family")
                .off("change")
                .on("change", (evt: any) => {
                    this.onFontChanged(evt.target);
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".font_size")
                .off("change")
                .on("change", (evt: any) => {
                    this.onTextSizeChanged(evt.target);
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".line_height")
                .off("change")
                .on("change", (evt: any) => {
                    this.onLineHeightChanged(evt.target);
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".theme_name")
                .off("change")
                .on("change", (evt: any) => {
                    this.onThemeChanged(evt.target);
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".enable_hyphens_checkbox")
                .attr("checked", await localforage.getItem("epube.enable-hyphens"))
                .off("click")
                .on("click", (evt: any) => {
                    localforage.setItem("epube.enable-hyphens", evt.target.checked);

                    if (confirm("Toggling hyphens requires page reload. Reload now?")) {
                        window.location.reload();
                    }
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".enable_wheel_checkbox")
                .attr("checked", await localforage.getItem("epube.enable-wheel"))
                .off("click")
                .on("click", (evt: any) => {
                    localforage.setItem("epube.enable-wheel", evt.target.checked);
                });

            if (typeof EpubeApp != "undefined") {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".keep_ui_checkbox").parent().parent().hide();
            } else {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".keep_ui_checkbox")
                .attr("checked", await localforage.getItem("epube.keep-ui-visible"))
                .off("click")
                .on("click", (evt: any) => {
                    localforage.setItem("epube.keep-ui-visible", evt.target.checked);
                });
            }

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".last-mod-timestamp").html(`${this.cosmeticVersion} &mdash; ${this.cacheVersion}
                (${this.isOnline() ? `<span class='text-success'>Online</span>` : `<span class='text-danger'>Offline</span>`})
                `);

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".font_family").val((await localforage.getItem("epube.fontFamily")) || DEFAULT_FONT_FAMILY);
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".theme_name").val((await localforage.getItem("epube.theme")) || 'default');

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            const zoom = $(".font_size").html("");

            for (let i = 10; i <= 32; i++) {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                const opt = $("<option>").val(i).html(i + " px");
                zoom.append(opt);
            }

            zoom.val((await localforage.getItem("epube.fontSize")) || DEFAULT_FONT_SIZE);

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            const line_height = $(".line_height").html("");

            for (let i = 100; i <= 220; i += 10) {
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                const opt = $("<option>").val(i).html(i + "%");
                line_height.append(opt);
            }

            line_height.val((await localforage.getItem("epube.lineHeight")) || DEFAULT_LINE_HEIGHT);

        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $('#dict-modal').on('shown.bs.modal', () => {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".dict_query")
                .off("keyup")
                .on("keyup", (evt: any) => {
                    if (evt.which === 13) {
                        evt.preventDefault();
                        this.lookupWord(null, null, '.dict_query');
                    }
                });

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".dict_result").scrollTop(0);
        });

        // TODO: make configurable
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".dict_search_btn").on("click", function() {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#dict-modal").modal('hide');
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            window.open("https://duckduckgo.com/?q=" + $(".dict_query").val());
        });

    }

    /**
     * @param {ePub.Book} book
     */
    initToc(book: any) {
        const _reader = this;

        function toc_loc_msg(href: any) {
            try {
                const cfiBase = book.spine.get(href).cfiBase;

                const loc = book.locations._locations.find(function(k: any) {
                    return k.indexOf(cfiBase) != -1
                });

                if (loc)
                    return Math.round(_reader.book.locations.locationFromCfi(loc) / LOCATION_DIVISOR);

            } catch (e) {
                console.warn(e);
            }

            return "";
        }

        /**
         * @param {ePub.NavItem} row
         * @param {JQuery<HTMLElement>} list
         * @param {number} nest
         */
        function process_toc_sublist(row: any, list: any, nest: any) {

            if (nest == 3) return false;

            if (row.subitems) {

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                const sublist = $("<ul class='toc_sublist list-unstyled'>");

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $.each(row.subitems, function(i: any, row: any) {

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    const a = $("<a>")
                        .attr('href', '#')
                        .html("<b class='pull-right'>" + toc_loc_msg(row.href) + "</b>" + _reader.escapeHtml(row.label))
                        .attr('data-href', row.href)
                        .click(function() {
                            book.rendition.display(a.attr('data-href'));
                        });

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    sublist.append($("<li>").append(a));

                    process_toc_sublist(row, sublist, nest + 1);

                });

                list.append(sublist);
            }
        }

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $('#toc-modal').on('shown.bs.modal', function() {

            const toc = book.navigation.toc;

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            const list = $(".toc_list");
            list.html("");

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $.each(toc, function(i: any, row: any) {

                // if anything fails here the toc entry is likely useless anyway (i.e. no cfi)
                try {
                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    const a = $("<a>")
                        .attr('href', '#')
                        .html("<b class='pull-right'>" + toc_loc_msg(row.href) + "</b>" + _reader.escapeHtml(row.label))
                        .attr('data-href', row.href)
                        .click(function() {
                            book.rendition.display(a.attr('data-href'));
                        });

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    list.append($("<li>").append(a));

                    process_toc_sublist(row, list, 0);

                } catch (e) {
                    console.warn(e);
                }
            });

            // well the toc didn't work out, might as well generate one
            if (list.children().length <= 1) {

                list.html("");

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $.each(book.spine.items, function (i: any, row: any) {

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    const a = $("<a>")
                        .attr('href', '#')
                        .attr('title', row.url)
                        .html(`Section ${i+1}`)
                        .attr('data-href', row.href)
                        .on('click', () => {
                            book.rendition.display(a.attr('data-href'));
                        });

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    list.append($("<li>").append(a));

                });
            }

        });
    }

    /* embedded styles may conflict with our font sizes, etc */
    /**
     * @param {Document} doc
     */
    cleanupEmbeddedStyles(doc: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(doc).find("p")
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                .filter((i: any, e: any) => (($(e).text().length >= MIN_LENGTH_TO_JUSTIFY) ? e : null))
                    .css("text-align", "justify");

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(doc).find("html")
                .attr("class", "");

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(doc).find("pre")
                .css("white-space", "pre-wrap");

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(doc).find("a, p, span, em, i, strong, b, body, header, section, div, big, small, table, tr, td, th, ul, ol, li")
                .attr("class", "")
                .css("font-family", "inherit")
                .css("font-size", "inherit")
                .css("line-height", "inherit")
                .css("color", "")
                .css("border", "none ! important")
                .css("background", "")
                .css("background-color", "")
                .attr("width", "")
                .attr("height", "");

        // same as above except for allowed font-size
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(doc).find("h1, h2, h3, h4, h5")
            .attr("class", "")
            .css("font-family", "inherit")
            .css("color", "")
            .css("border", "none ! important")
            .css("background", "")
            .css("background-color", "");

        if (typeof (this.hyphenate as any).en != "undefined") {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(doc).find('p, div').each((i: any, elem: any) => {
    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
    const p = $(elem);
    p.html((this.hyphenate as any).en(p.html()));
    p.html((this.hyphenate as any).ru(p.html()));
});
        }
    }

    /**
     * @param {string} base_url
     */
    generateFontsCss(base_url: any) {
        return `
            /** Calibri */

            @font-face {
                font-family: 'Calibri';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/calibriz.ttf']});
                font-style: italic;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Calibri';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/calibrib.ttf']});
                font-style: normal;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Calibri';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/calibrii.ttf']});
                font-style: italic;
                font-weight : 400;
            }

            @font-face {
                font-family: 'Calibri';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/calibri.ttf']});
                font-style: normal;
                font-weight : 400;
            }

            /** Cambria */

            @font-face {
                font-family: 'Cambria';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/cambriab.ttf']});
                font-style: normal;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Cambria';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/cambriaz.ttf']});
                font-style: italic;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Cambria';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/cambriai.ttf']});
                font-style: italic;
                font-weight : 400;
            }

            @font-face {
                font-family: 'Cambria';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/cambria.ttf']});
                font-style: normal;
                font-weight : 400;
            }

            /** Caecilia */

            @font-face {
                font-family: Caecilia;
                src: url(${this.loader._res_data[base_url + 'lib/fonts/caecilia.ttf']});
                font-weight : normal;
            }

            @font-face {
                font-family: Caecilia;
                src: url(${this.loader._res_data[base_url + 'lib/fonts/caeciliab.ttf']});
                font-weight : bold;
            }

            @font-face {
                font-family: Caecilia;
                src: url(${this.loader._res_data[base_url + 'lib/fonts/caeciliai.ttf']});
                font-style : italic;
            }

            /** Palatino */

            @font-face {
                font-family: 'Palatino';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/palab.ttf']});
                font-style: normal;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Palatino';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/palabi.ttf']});
                font-style: italic;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Palatino';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/palai.ttf']});
                font-style: italic;
                font-weight : 400;
            }

            @font-face {
                font-family: 'Palatino';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/pala.ttf']});
                font-style: normal;
                font-weight : 400;
            }

            /** Consolas */

            @font-face {
                font-family: 'Consolas';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/consolab.ttf']});
                font-style: normal;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Consolas';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/consolaz.ttf']});
                font-style: italic;
                font-weight : 700;
            }

            @font-face {
                font-family: 'Consolas';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/consolai.ttf']});
                font-style: italic;
                font-weight : 400;
            }

            @font-face {
                font-family: 'Consolas';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/consola.ttf']});
                font-style: normal;
                font-weight : 400;
            }

            /** IBM Plex Mono */

            @font-face {
                font-family: 'IBM Plex Mono';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/IBMPlexMono-Bold.otf']});
                font-style: normal;
                font-weight : 700;
            }

            @font-face {
                font-family: 'IBM Plex Mono';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/IBMPlexMono-BoldItalic.otf']});
                font-style: italic;
                font-weight : 700;
            }

            @font-face {
                font-family: 'IBM Plex Mono';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/IBMPlexMono-TextItalic.otf']});
                font-style: italic;
                font-weight : 400;
            }

            @font-face {
                font-family: 'IBM Plex Mono';
                src: url(${this.loader._res_data[base_url + 'lib/fonts/IBMPlexMono-Text.otf']});
                font-style: normal;
                font-weight : 400;
            }
            `;
    }

    /**
     * @param {ePub.NavItem} entry
     * @param {number} nest
     */
    flattenTocSubItems(entry: any, nest: any) {
        let rv: any = [];

        if (nest == 3) return false;

        if (entry.subitems) {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $.each(entry.subitems, (i: any, r: any) => {
                r._nest = nest;

                rv.push(r);
                rv = rv.concat(this.flattenTocSubItems(r, nest+1));
            });
        }

        return rv;
    }

    /**
     * @param { ePub.Book } book
     *
     * @returns { ePub.NavItem[] }
     */
    flattenToc(book: any) {
        if (this._flattened_toc) {
            return this._flattened_toc;
        } else {
            let rv: any = [];

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $.each(book.navigation.toc, (i: any, r: any) => {
                r._nest = 0;

                rv.push(r);
                rv = rv.concat(this.flattenTocSubItems(r, 1));
            });

            this._flattened_toc = rv;

            return rv;
        }
    }

    /**
     * @param { ePub.Book } book
     * @param { any[] } toc
     */
    generateTocBar(book: any, toc: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".spacer")
            .html("");

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $.each(toc, function(i: any, te: any) {
            try {
                const cfiBase = book.spine.get(te.href).cfiBase;
                const loc = book.locations._locations.find(function(k: any) {
                    return k.indexOf(cfiBase) != -1
                });

                if (loc) {
                    const pct = Math.round(book.locations.percentageFromCfi(loc) * 100);

                    // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                    $(".spacer").append(
                        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                        $("<div class='toc-bar-entry'>")
                            .attr('data-nest-level', te._nest)
                            .css('left', pct + '%')
                            .css('_width', (3 - te._nest) + "px")
                            .attr("title", te.label)
                        )

                }

            } catch (e) {
                console.warn(e);
            }
        });

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".spacer").append($("<div class='toc-bar-entry current-position'>"));

        this.updateTocBarPosition(book, book.rendition.currentLocation())
    }

    /**
     * @param {ePub.Book} book
     * @param {ePub.Location} location
     */
    updateTocBarPosition(book: any, location: any) {
        const cur_pct = Math.round(location.start.location / book.locations.length() * 100);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".toc-bar-entry.current-position")
                .css('left', cur_pct + '%');
    }

    async applyTheme() {
        let fontSize = await localforage.getItem("epube.fontSize");
        let fontFamily = await localforage.getItem("epube.fontFamily");
        let lineHeight = await localforage.getItem("epube.lineHeight");

        fontSize = fontSize ? fontSize + "px" : DEFAULT_FONT_SIZE + "px";
        fontFamily = fontFamily ? fontFamily : DEFAULT_FONT_FAMILY;
        lineHeight = lineHeight ? lineHeight + "%" : DEFAULT_LINE_HEIGHT + "%";

        console.log('style', fontFamily, fontSize, lineHeight);
        console.log('applying default theme styles...');

        if (this.book && this.book.rendition)
            this.book.rendition.themes.default({
                html: {
                    'font-size': fontSize,
                    'font-family': "'" + fontFamily + "'",
                    'line-height': lineHeight,
                    'text-align': 'justify',
                    'text-indent': '1em'
                }
            });

        let theme = (await localforage.getItem("epube.theme")) || "default";

        console.log('called for theme', theme);

        if (theme == "default" && typeof EpubeApp != "undefined")
            if (EpubeApp.isNightMode())
                theme = "night";

        console.log('setting main UI theme', theme);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("body")
            .attr("class", typeof EpubeApp != "undefined" ? "is-epube-app" : "")
            .addClass("epube-reader theme-" + theme)
            .attr("data-is-loading", "false");

        if (typeof EpubeApp != "undefined") {
            window.setTimeout(function() {
                const body = document.querySelector("body");
                const bg_color = body ? window.getComputedStyle(body, null)
                    .getPropertyValue("background-color") : "";

                let match = bg_color.match(/rgb\((\d{1,}), (\d{1,}), (\d{1,})\)/);

                if (match) {
                    console.log("sending bgcolor", match);

                    EpubeApp.setStatusBarColor(parseInt(match[1]), parseInt(match[2]), parseInt(match[3]));
                }

                const title = document.querySelector(".header .title");
                const accent_color = title ? window.getComputedStyle(title, null)
                    .getPropertyValue("color") : "";

                match = accent_color.match(/rgb\((\d{1,}), (\d{1,}), (\d{1,})\)/);

                if (match) {
                    console.log("sending accent_color", match);

                    EpubeApp.setAccentColor(parseInt(match[1]), parseInt(match[2]), parseInt(match[3]));
                }

            }, 250);
        }

        if (this.book && this.book.rendition)
            this.book.rendition.getContents().forEach((rendition: any) => {
                console.log(`applying styles and theme ${theme} to `, rendition);

                rendition.css("font-size", fontSize);
                rendition.css("font-family", "'" + fontFamily + "'");
                rendition.css("line-height", lineHeight);
                rendition.css("text-align", 'justify');

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(rendition.document).find("body")
                    .attr("class", typeof EpubeApp != "undefined" ? "is-epube-app" : "")
                    .addClass("theme-" + theme);
            });
    }

    /**
     * @param {JQuery.KeyUpEvent<Document, undefined, Document, Document>} e
     */
    hotkeyHandler(e: any) {
        try {
            //console.log('K3:' + e.which, e);

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            if ($(".modal").is(":visible"))
                return;

            // right or space or pagedown
            if (e.which == 39 || e.which == 32 || e.which == 34) {
                e.preventDefault();
                this.nextPage();
            }

            // left or pageup
            if (e.which == 37 || e.which == 33) {
                e.preventDefault();
                this.prevPage();
            }

            // esc
            if (e.which == 27) {
                e.preventDefault();
                this.showUI(true);
            }
        } catch (e) {
            console.warn(e);
        }
    }

    resizeSideColumns() {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        let width = $("#reader").position().left;

        if (this.book && this.book.rendition)
            this.book.rendition.getContents().forEach((rendition: any) => {
                const body = rendition.document.querySelector('body');

                if (body)
                    width += parseInt(rendition.window.getComputedStyle(body).getPropertyValue('padding-left'));
            });

        console.log(`resizing side columns to ${width} px`);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#left, #right").width(width);
    }

    async markAsRead() {
        if (confirm("Mark book as read?")) {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#settings-modal").modal('hide');

            const total = 100;
            const lastCfi = this.book.locations.cfiFromPercentage(1);
            const lastread_timestamp = new Date().getTime();

            if (this.isOnline()) {
                /** @type {HttpResponse} */
                const data = await Http.post("backend.php", { op: "storelastread", page: String(total), cfi: lastCfi, id: this.urlParam("id"), timestamp: String(lastread_timestamp) });
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".lastread_input").val(data.data.page + '%');
            }

            await localforage.setItem(this.cacheId("lastread"),
                {cfi: lastCfi, page: total, total: total, timestamp: lastread_timestamp});

            await this.openLastRead();
        }
    }

    async close() {
        const location = this.book.rendition.currentLocation();

        const currentCfi = location.start.cfi;
        const currentPage = Math.round(this.book.locations.percentageFromCfi(currentCfi) * 100);
        const totalPages = 100;
        const lastread_timestamp = new Date().getTime();

        await localforage.setItem(this.cacheId("lastread"),
            {cfi: currentCfi, page: currentPage, total: totalPages, timestamp: lastread_timestamp});

        if (this.isOnline()) {
            try {
                await Http.post("backend.php", { op: "storelastread", id: this.urlParam("id"), page: String(currentPage),
                    cfi: currentCfi, timestamp: String(lastread_timestamp) });
            } catch (e) {
                console.warn('storelastread failed', e);
            }
            window.location.href = this.urlParam("rt") ? "index.html?mode=" + this.urlParam("rt") : "index.html";
        } else {
            window.location.href = "index.html";
        }
    }

    /** @param {string} [suffix] */
    cacheId(suffix: any) {
        return "epube-book." + this.urlParam("b") + (suffix ? "." + suffix : "");
    }

    /**
     * @param {boolean} show
     */
    showUI(show: any) {
        if (show)
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".header,.footer").fadeIn();
        else
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".header,.footer").fadeOut();
    }

    toggleUI() {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        if ($(".header").is(":visible"))
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".header,.footer").fadeOut();
        else
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".header,.footer").fadeIn();
    }

    async lookupWord(word: any, callback: any, elem: any) {
        if (elem)
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            word = $(elem).val();

        word = word.replace(/­/g, "");

        console.log('lookupWord', word);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".dict_result").html('Loading, please wait...');

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#dict-modal").modal('show');

        try {
            /** @type {HttpResponse} */
            const data = await Http.post("backend.php", {op: 'define', word: word});

            if (data.data) {

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".dict_result").html(data.data.result.map((r: any) => this.escapeHtml(String(r))).join("<br/>"));
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $(".dict_query").val(word);

                if (callback) callback();
            }
        } catch (e) {
            // @type {NetworkError}
            const err = /** @type {HttpError} */(e);

            console.error(err);

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".dict_result").html(`Network error while looking up word: ${this.escapeHtml((String)((err as any).responseText))}.`);
        }
    }

    /**
     * @returns {Promise<void>}
     */
    async search() {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const query = $(".search_input").val();
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const list = $(".search_results");

        list.html("");

        if (!query) return;

        list.html("<li>Loading, please wait...</li>");

        try {
            const searchResults = await Promise.all(
                this.book.spine.spineItems.map(async (item: any) => {
                    try {
                        await item.load(this.book.load.bind(this.book));
                        const results = await item.find(`${query}`);
                        return results;
                    } finally {
                        await item.unload();
                    }
                })
            );

            list.html("");

            searchResults.flat().forEach((row: any) => {
                console.log('sr', row);

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                const a = $("<a>")
                    .attr('href', '#')
                    .html(`<b class='pull-right'>${this.book.locations.locationFromCfi(row.cfi)}</b>${this.escapeHtml(row.excerpt)}`)
                    .attr('data-cfi', row.cfi)
                    .on('click', () => {
                        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                        this.book.rendition.display($(a).attr('data-cfi'));
                    });

                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                list.append($("<li>").append(a));
            });
        } catch (e) {
            console.error('Search failed:', e);
        }
    }

    nextPage() {
            this.book.rendition.next();

            if (typeof EpubeApp != "undefined")
                EpubeApp.showActionBar(false);
            else
                localforage.getItem("epube.keep-ui-visible").then((keep: any) => {
                    if (!keep) this.showUI(false);
                });
    }

    prevPage() {
        this.book.rendition.prev();

        if (typeof EpubeApp != "undefined")
            EpubeApp.showActionBar(false);
        else
            localforage.getItem("epube.keep-ui-visible").then((keep: any) => {
                if (!keep) this.showUI(false);
            });
    }

    /**
     * @param {HTMLElement} elem
     */
    async openPrevious(elem: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const cfi = $(elem).attr("data-location-cfi");

        if (cfi)
            await this.book.rendition.display(cfi);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(elem).fadeOut();
    }

    blockLastReadUpdate() {
        console.log('blocking last read updates...');

        if (this._prevent_lastread_timeout)
            window.clearTimeout(this._prevent_lastread_timeout);

        this._prevent_lastread_timeout = window.setTimeout(() => {
            this._prevent_lastread = false;
            this._prevent_lastread_timeout = false;
            console.log('unblocked last read updates');
        }, 1000);

        this._prevent_lastread = true;
    }

    /**
     * @param { ePub.Book } book
     * @param { ePub.Location } location
     */
    async onRelocated(book: any, location: any) {
        // locations not generated yet
        if (book.locations.length() == 0)
            return;

        const currentCfi = location.start.cfi;
        const currentPct = Math.round(book.locations.percentageFromCfi(currentCfi) * 100);

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#cur_page").text(Math.floor(location.start.location / LOCATION_DIVISOR));
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#total_pages").text(Math.floor(book.locations.length() / LOCATION_DIVISOR));
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#page_pct").text(Math.round(book.locations.percentageFromCfi(currentCfi)*100) + '%');

        this.updateTocBarPosition(book, location);

        const displayed = location.start.displayed;

        if (displayed) {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#chapter_cur_page").text(displayed.page);
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#chapter_total_pages").text(displayed.total);

            if (displayed.total > 0)
                // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
                $("#chapter_pct").text(Math.round(displayed.page / displayed.total * 100) + '%')
        }

        if (this.startup_finished && this.last_stored_cfi != currentCfi && !this._prevent_lastread) {
            const lastread_timestamp = new Date().getTime();

            console.log("storing lastread", currentPct, currentCfi, lastread_timestamp);

            await localforage.setItem(this.cacheId("lastread"),
                {cfi: currentCfi, page: currentPct, total: 100, timestamp: lastread_timestamp});

            if (this.isOnline()) {
                console.log("updating remote lastread", currentCfi);
                this.last_stored_cfi = currentCfi;

                Http.post("backend.php", { op: "storelastread", id: this.urlParam("id"), page: String(currentPct),
                    cfi: currentCfi, timestamp: String(lastread_timestamp) }).catch((e) => {
                    console.warn('storelastread failed', e);
                });
            }
        }
    }

    async clearLastRead() {
        if (confirm("Reset reading progress for this book?")) {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#settings-modal").modal('hide');

            const total = this.book.locations.length();
            const lastread_timestamp = new Date().getTime();

            if (this.isOnline())
                await Http.post("backend.php", { op: "storelastread", page: String(PAGE_RESET_PROGRESS), cfi: "", id: this.urlParam("id"), timestamp: String(lastread_timestamp) });

            await localforage.setItem(this.cacheId("lastread"),
                {cfi: "", page: 0, total: total, timestamp: lastread_timestamp});

            await this.book.rendition.display(this.book.locations.cfiFromPercentage(0));

            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $(".lastread_input").val('0%');
        }
    }

    async resetLocations() {
        if (confirm("Reset stored pagination data? This will also reset reading progress.")) {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("#settings-modal").modal('hide');

            await localforage.removeItem(this.cacheId("lastread"));
            await localforage.removeItem(this.cacheId("locations"));

            await Http.post("backend.php", { op: "storelastread", page: String(PAGE_RESET_PROGRESS), cfi: "", id: this.urlParam("id"), timestamp: String(new Date().getTime()) })

            // this might return 404 and its okay
            await Http.post("backend.php",
                { op: "deletepagination", id: this.urlParam("id") }).catch((e) => console.log(e))

            window.location.reload();
        }
    }

    async openLastRead() {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".loading").show();
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".loading-message").html("Opening last read page…");

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $("#settings-modal").modal('hide');

        const rendition = this.book.rendition;

        if (!rendition) {
            console.error('no rendition to work on');
            return;
        }

        let location_found = false;

        const lr_local = (await localforage.getItem(this.cacheId("lastread"))) || {};
        console.log('got local lastread', lr_local);

        if (this.isOnline()) {
            try {
                /** @type {HttpResponse} */
                const lr_remote = await Http.get("backend.php", { op: "getlastread", id: this.urlParam("id") });

                console.log('got remote lastread', lr_remote.data);

                if (lr_remote.data) {
                    if (lr_remote.data.cfi && lr_local.cfi != lr_remote.data.cfi && (lr_remote.data.page >= (lr_local.page || 0))) {
                        console.log(`using remote lastread cfi ${lr_remote.data.cfi}: cfi is different and remote pct ${lr_remote.data.page}% is further than local pct ${lr_local.page}%`);

                        await localforage.setItem(this.cacheId("lastread"),
                            {cfi: lr_remote.data.cfi, page: lr_remote.data.page, total: lr_remote.data.total, timestamp: lr_remote.data.timestamp});

                        location_found = await this.moveToCfiVerify(rendition, lr_remote.data.cfi);
                    }
                }
            } catch (e) {
                console.log('unable to get remote lastread, continuing...');
                console.warn(e);
            }
        }

        // for some reason this might not actually open *exact* CFI but it should generally be close enough after a few attempts,
        // that's why we no longer reset to page 1 after trying local CFI
        if (!location_found) {
            if (lr_local && lr_local.cfi) {
                console.log(`using local lastread cfi: ${lr_local.cfi}`);
                try {
                    await this.moveToCfiVerify(rendition, lr_local.cfi);
                } catch (e) {
                    console.warn(e);
                }
            }
        }

        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        $(".loading").fadeOut();
    }

    /**
     * @param {?string} a
     * @param {?string} b
     */
    calculateCfiDelta(a: any, b: any) {
        if (!a || !b)
            return -1;

        // @ts-expect-error TS(2304): Cannot find name 'ePub'.
        const acfi = new ePub.CFI(a);
        // @ts-expect-error TS(2304): Cannot find name 'ePub'.
        const bcfi = new ePub.CFI(b);

        console.log('calculateCfiDelta', acfi, bcfi);

        if (acfi.path.steps.length != bcfi.path.steps.length)
            return -1;

        let delta = 0;

        // this is about as ad-hoc as it gets...
        for (let i = 0; i < acfi.path.steps.length; i++) {

            // is this possible? who knows!
            if (acfi.path.steps[i].type != bcfi.path.steps[i].type)
                return -1;

            // different "filepos" or w/e
            if (acfi.path.steps[i].id != bcfi.path.steps[i].id)
                return -1;

            if (acfi.path.steps[i].id === null && acfi.path.steps[i].type === 'element')
                delta += Math.abs(acfi.path.steps[i].index - bcfi.path.steps[i].index);
        }

        return delta;
    }

    /**
     * @param {ePub.Rendition} rendition
     * @param {string} cfi
     */
    async moveToCfiVerify(rendition: any, cfi: any, attempts = 5, maxDelta = 5) {
        for (let att = 1; att < attempts; att++) {
            this.blockLastReadUpdate();

            console.log(`trying to open ${cfi}: attempt ${att} of ${attempts}...`);

            /* eslint-disable no-await-in-loop */
            await rendition.display(cfi); // we need to be synchronous here

            let moved_to;

            try {
                moved_to = rendition.currentLocation().start.cfi;
            } catch (e) {
                console.warn('location not yet available, will retry:', e);
            }

            try {
                const delta = this.calculateCfiDelta(cfi, moved_to ?? null);

                console.log(`opened cfi ${moved_to} expected ${cfi}; delta: ${delta}`);

                if (moved_to == cfi || (delta != -1 && delta <= maxDelta)) {
                    console.log("cfi move verified!");
                    return true;
                }
            } catch (e) {
                console.warn('exception while parsing cfi, will retry: ', e);
            }
        }

        return false;
    }

    /**
     * @param {HTMLElement} elem
     */
    async onThemeChanged(elem: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const theme = $(elem).val();

        await localforage.setItem("epube.theme", theme);
        this.applyTheme();
    }

    /**
     * @param {HTMLElement} elem
     */
    async onLineHeightChanged(elem: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const height = $(elem).val();

        await localforage.setItem("epube.lineHeight", height);
        this.applyTheme();
    }

    /**
     * @param {HTMLElement} elem
     */
    async onTextSizeChanged(elem: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const size = $(elem).val();

        await localforage.setItem("epube.fontSize", size);
        this.applyTheme();
    }

    /**
     * @param {HTMLElement} elem
     */
    async onFontChanged(elem: any) {
        // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
        const font = $(elem).val();

        await localforage.setItem("epube.fontFamily", font);
        this.applyTheme();
    }
}

class ReaderLoader {
    _res_data = {};

    /**
     * @param {ReaderClass} app
     */
    async init(app: any) {
        const cacheName = await app.getActiveCacheName();

        console.log('loader init for cache:', cacheName);

        if (typeof EpubeApp != "undefined") {
            // @ts-expect-error TS(2581): Cannot find name '$'. Do you need to install type ... Remove this comment to see the full error message
            $("body").addClass("epube-app");
        }

        // Reader runs inside an iframe where the service worker can't intercept requests.
        // We read resources directly from the cache (no network) and inject them into the iframe.

        const cache = await caches.open(cacheName);
        const cacheKeys = await cache.keys();

        const promises = [];
        let loadFailed = false;

        for (const req of cacheKeys) {
            // Skip API responses — we only need static assets for the iframe
            if (req.url.match(/backend\.php/)) continue;

            const response = await cache.match(req.url);
            if (!response) {
                console.warn('[loader] cache miss for', req.url);
                loadFailed = true;
                continue;
            }

            const url = new URL(req.url);
            url.searchParams.delete("ts");
            const key = url.toString();

            let promise;
            if (req.url.match(/\.(ttf|otf)$/)) {
                promise = response.blob().then((blob) => {
                    // @ts-expect-error TS(7053): Element implicitly has an 'any' type because expre... Remove this comment to see the full error message
                    this._res_data[key] = URL.createObjectURL(blob);
                });
            } else {
                promise = response.text().then((text) => {
                    // @ts-expect-error TS(7053): Element implicitly has an 'any' type because expre... Remove this comment to see the full error message
                    this._res_data[key] = text;
                });
            }

            promises.push(promise.catch((err) => {
                console.warn('[loader] failed to read', req.url, err);
                loadFailed = true;
            }));
        }

        // @ts-expect-error TS(2550): Property 'allSettled' does not exist on type 'Prom... Remove this comment to see the full error message
        await Promise.allSettled(promises);

        if (Object.keys(this._res_data).length === 0) loadFailed = true;

        console.log('[loader] loaded', Object.keys(this._res_data).length, 'resources, failed:', loadFailed);

        return loadFailed;
    }
}
