// @ts-check

'use strict';

/* global localforage, EpubeApp, $, setupCsrfPrefilter */

class Cookie {
    static set(name, value, lifetime) {
        const d = new Date();
        d.setTime(d.getTime() + lifetime * 1000);
        const expires = "expires=" + d.toUTCString();
        document.cookie = name + "=" + encodeURIComponent(value) + "; " + expires;
    }

    static get(name) {
        name = name + "=";
        const ca = document.cookie.split(';');
        for (let i=0; i < ca.length; i++) {
            let c = ca[i];
            while (c.charAt(0) == ' ') c = c.substring(1);
            if (c.indexOf(name) == 0) return decodeURIComponent(c.substring(name.length, c.length));
        }
        return "";
    }

    static delete(name) {
        const expires = "expires=Thu, 01-Jan-1970 00:00:01 GMT";
        document.cookie = name + "=; " + expires;
    }
}

class AppCommon {
    urlParam(name){
        try {
            const results = new RegExp('[\?&]' + name + '=([^&#]*)').exec(window.location.href);
            if (!results) return "";
            return decodeURIComponent(results[1].replace(/\+/g, " ")) || "";
        } catch (e) {
            return "";
        }
    }

    isOnline() {
        if (typeof EpubeApp != "undefined" && typeof EpubeApp.isOnline != "undefined")
            return EpubeApp.isOnline();
        else
            return navigator.onLine;
    }

    async getActiveCacheName() {
        const registration = await navigator.serviceWorker.ready;
        const worker = registration.active;

        if (!worker) return null;

        return new Promise((resolve) => {
            const channel = new MessageChannel();

            // Listen for the service worker's response
            channel.port1.onmessage = (event) => {
                resolve(event.data.cacheName);
            };

            // Dispatch message to the service worker along with the response port
            worker.postMessage({ type: 'GET_CACHE_NAME' }, [channel.port2]);
        });
    }

    async getActiveCacheVersion() {
        const registration = await navigator.serviceWorker.ready;
        const worker = registration.active;

        if (!worker) return null;

        return new Promise((resolve) => {
            const channel = new MessageChannel();

            // Listen for the service worker's response
            channel.port1.onmessage = (event) => {
                resolve(event.data.cacheName);
            };

            // Dispatch message to the service worker along with the response port
            worker.postMessage({ type: 'GET_CACHE_VERSION' }, [channel.port2]);
        });
    }

    initNightMode() {
        if (typeof EpubeApp != "undefined") {
            this.applyNightMode(EpubeApp.isNightMode());
            return;
        }

        if (window.matchMedia) {
            const mql = window.matchMedia('(prefers-color-scheme: dark)');

            mql.addEventListener("change", () => {
                this.applyNightMode(mql.matches);
            });

            this.applyNightMode(mql.matches);
        }
    }

    applyNightMode(is_night) {
        console.log("night mode changed to", is_night);

        $("#theme_css").attr("href",
            "lib/bootstrap/v3/css/" + (is_night ? "theme-dark.min.css" : "bootstrap-theme.min.css"));
    }
}

/* eslint-disable-next-line no-unused-vars */
class AppClass extends AppCommon {
    _dl_progress_timeout;

    index_mode = "";

    index_query = "";

    index_offset = 0;

    cached_urls = [];

    version = BUILD_CACHE_VERSION;

    cosmeticVersion = BUILD_VERSION;

    // cacheManifest = [];

    csrf_token = "";

    async init() {
        console.log('version', this.version, 'current, worker', await this.getActiveCacheVersion());

        // Read URL params for mode/query/offset
        this.index_mode = this.urlParam("mode") || "";
        this.index_query = this.urlParam("query") || "";
        const offsetParam = parseInt(this.urlParam("offset"));
        this.index_offset = isNaN(offsetParam) ? 0 : offsetParam;

        // Update navbar active states
        if (this.index_mode === "favorites") {
            $(".index_favorites").addClass("active");
            $(".download_all_link").show();
            $(".logout_link").hide();
        } else {
            $(".index_all").addClass("active");
            $(".download_all_link").hide();
        }

        $(".search_query").val(this.index_query);

        // Auth check: call backend with a minimal request; 401 means unauthorized
        try {
            const authParams = new URLSearchParams({op: "list", limit: "1"});
            await $.get("backend.php?" + authParams.toString());
            // If we get here without error, we're authenticated
        } catch (e) {
            // 401 Unauthorized — redirect to login
            window.location.href = "login.php";
            return;
        }

        this.csrf_token = Cookie.get('epube_csrf_token');

        setupCsrfPrefilter(this.csrf_token);

        if (typeof EpubeApp != "undefined") {
            $(".navbar").hide();
            $(".epube-app-filler").show();
            $(".separate-search").show();
            $("body").addClass("is-epube-app");

            if (this.index_mode == "favorites")
                EpubeApp.setPage("PAGE_FAVORITES");
            else
                EpubeApp.setPage("PAGE_LIBRARY");
        }

        this.initNightMode();
        this.initCommonEventHandlers();

        this.populateList();

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', () => {
                // Future: handle SW messages (e.g., update available notifications)
            });

            this.showCovers();
            this.updateOfflinePrompts();
            //this.refreshCache();

        } else {
            $(".container-main")
                .addClass("alert alert-danger")
                .html("Service worker support missing in browser (are you using plain HTTP?).");
        }
    }

    initCommonEventHandlers() {
        /* $(".refresh_cache_link").on('click', () => {
            this.refreshCache(true);
        }); */

        $(".remove_all_downloads").on('click', () => {
            this.removeAll();
        });

        $(".logout_link").on('click', () => {
            this.logout();
        });

        $(".download_all_link").on('click', (e) => {
            e.preventDefault();
            this.getAll();
        });

        $(".cosmetic_version").attr('title', this.cosmeticVersion);

    }

    logout() {
        $.post("backend.php", {op: "logout"}).then(() => {
            window.location.reload();
        });
    }

    async showSummary(elem) {
        const bookId = elem.getAttribute("data-book-id");

        if (this.isOnline()) {

            const data = await $.post("backend.php", {op: 'getinfo', id: bookId});
            const comment = data.comment ? data.comment : 'No description available';

            $("#summary-modal .modal-title").text(data.title);
            $("#summary-modal .book-summary").html(comment);

            $("#summary-modal").modal();

        } else {
            const data = await localforage.getItem("epube-book." + bookId);
            const comment = data.comment ? data.comment : 'No description available';

            $("#summary-modal .modal-title").text(data.title);
            $("#summary-modal .book-summary").html(comment);

            $("#summary-modal").modal();
        }

        return false;
    }

    showCovers() {
        $("img[data-book-id]").each((i, elem) => {
            const e = $(elem);

            if (e.attr('data-cover-link')) {
                const img = $("<img>")
                    .on("load", () => {
                        e.css("background-image", "url(" + e.attr('data-cover-link') + ")")
                            .fadeIn();

                        img.attr("src", null);
                    })
                    .attr("src", e.attr('data-cover-link') ?? "");
            }
        });
    }

    toggleFavorite(elem) {
        const bookId = elem.getAttribute("data-book-id");

        if (elem.getAttribute("data-is-fav") == "0" || confirm("Remove favorite?")) {

            $.post("backend.php", {op: "togglefav", id: bookId}, (data) => {
                if (data) {
                    let msg = "[Error]";

                    if (data.status == 0) {
                        msg = "Add to favorites";
                    } else if (data.status == 1) {
                        msg = "Remove from favorites";
                    }

                    $(elem).html(msg).attr('data-is-fav', data.status);

                    if (this.index_mode == "favorites" && data.status == 0) {
                        $("#cell-" + bookId).remove();
                    }
                }
            });
        }

        return false;
    }

    /* async refreshCache(force) {
        if ('serviceWorker' in navigator) {
            const cachedVersion = await localforage.getItem("epube.cache-version");

            console.log('cached version', cachedVersion, 'current version', this.version);

            if (force || cachedVersion != this.version) {
                console.log('cache needs update, reloading...');

                // Show progress if SW is already controlling the page
                if (navigator.serviceWorker.controller) {
                    $(".dl-progress")
                        .show()
                        .addClass("alert-info")
                        .html("Updating cache...");
                }

                await localforage.setItem("epube.cache-version", this.version);

                // Reload — the SW will precache new assets on install
                // and serve from cache on the next load
                window.location.reload();
            } else {
                // Version matches — save it so we don't keep reloading
                await localforage.setItem("epube.cache-version", this.version);
            }
        }
    } */

    updateOfflinePrompts() {
        const elems = $(".offline_dropitem");

        $.each(elems, (i, elem) => {
            this.updateOfflinePrompt(elem);
        });
    }

    async updateOfflinePrompt(elem) {
        const bookId = elem.getAttribute("data-book-id");
        const cacheId = "epube-book." + bookId;

        const book = await localforage.getItem(cacheId);

        if (book) {
            elem.onclick = () => {
                this.remove(bookId, () => {
                    this.updateOfflinePrompt(elem);
                });

                return false;
            };

            elem.innerHTML = "Remove offline data";

        } else {
            elem.onclick = () => {
                this.get(bookId, () => {
                    this.updateOfflinePrompt(elem);
                });
                return false;
            };

            elem.innerHTML = "Make available offline";
        }
    }

    async offlineInit() {
        console.log('version', this.version, 'current, worker', await this.getActiveCacheVersion());

        if (typeof EpubeApp != "undefined") {
            $(".navbar").hide();
            $(".epube-app-filler").show();
            $("body").addClass("is-epube-app");

            EpubeApp.setPage("PAGE_OFFLINE");
        }

        this.initNightMode();
        this.initCommonEventHandlers();

        $(".search_query").val(this.urlParam("query"));

        this.populateOfflineList();
    }

    get(bookId, callback) {
        console.log("offline cache: " + bookId);

        $.post("backend.php", {op: "getinfo", id: bookId}, (data) => {

            if (data) {
                const cacheId = 'epube-book.' + bookId;

                localforage.setItem(cacheId, data).then((data) => {

                    console.log(cacheId + ' got data');

                    const promises = [];

                    promises.push(fetch('backend.php?op=download&id=' + data.epub_id, {credentials: 'same-origin'}).then(function(resp) {
                        if (resp.status == 200) {
                            console.log(cacheId + ' got book');

                            localforage.setItem(cacheId + '.book', resp.blob());
                        }
                    }));

                    promises.push(fetch("backend.php?op=getpagination&id=" + data.epub_id, {credentials: 'same-origin'}).then(function(resp) {
                        if (resp.status == 200) {
                            console.log(cacheId + ' got pagination');

                            resp.text().then(function(text) {
                                localforage.setItem(cacheId + '.locations', JSON.parse(text));
                            });
                        }
                    }));

                    promises.push(fetch("backend.php?op=getlastread&id=" + data.epub_id, {credentials: 'same-origin'}).then(function(resp) {
                        if (resp.status == 200) {
                            console.log(cacheId + ' got lastread');
                            resp.text().then(function(text) {
                                localforage.setItem(cacheId + '.lastread', JSON.parse(text));
                            });
                        }
                    }));

                    if (data.has_cover) {
                        promises.push(fetch("backend.php?op=cover&id=" + bookId, {credentials: 'same-origin'}).then(function(resp) {
                            if (resp.status == 200) {
                                console.log(cacheId + ' got cover');
                                localforage.setItem(cacheId + '.cover', resp.blob());
                            }
                        }));
                    }

                    Promise.all(promises).then(() => {
                        console.log('download done, running callback', callback);

                        callback();

                        $(".dl-progress")
                            .show()
                            .html("Finished downloading <b>" + data.title + "</b>");

                        window.clearTimeout(this._dl_progress_timeout);

                        this._dl_progress_timeout = window.setTimeout(function() {
                            $(".dl-progress").fadeOut();
                        }, 5*1000);
                    })

                });
            }
        });
    }

    getAll() {
        if (confirm("Download all books on this page?")) {

            $(".row > div").each((i, row) => {
                const bookId = ($(row).attr("id") ?? "").replace("cell-", "");
                const dropitem = $(row).find(".offline_dropitem")[0] ?? null;

                if (bookId) {
                    const cacheId = 'epube-book.' + bookId;

                    localforage.getItem(cacheId).then((book) => {
                        if (!book) {
                            this.get(bookId, () => {
                                this.updateOfflinePrompt(dropitem);
                            });
                        }
                    });
                }
            });
        }
    }

    removeFromList(elem) {
        const bookId = elem.getAttribute("data-book-id");

        this.remove(bookId, () => {
            $("#cell-" + bookId).remove();
        });
    }

    remove(id, callback) {
        if (confirm("Remove download?")) {

            const cacheId = "epube-book." + id;
            const promises = [];

            console.log("offline remove: " + id);

            localforage.iterate(function(value, key /*, i */) {
                if (key.match(cacheId)) {
                    promises.push(localforage.removeItem(key));
                }
            });

            Promise.all(promises).then(() => {
                console.log('remove done, running callback', callback);

                // just promise.all is not enough, need to wait a bit for localforage to actually delete item (?)
                window.setTimeout(() => {
                    callback();
                }, 250);
            });
        }
    }

    populateList() {
        const params = new URLSearchParams({
            op: "list",
            mode: this.index_mode,
            query: this.index_query,
            offset: String(this.index_offset),
            limit: String(60),
        });

        $.get("backend.php?" + params.toString()).done((data) => {
            const books = $("#books_container");
            books.html("");

            if (data.books && data.books.length > 0) {
                data.books.forEach((book) => {
                    const thumb_class = book.is_read ? "read" : "";
                    const title_class = book.in_progress ? "in_progress" : "";
                    const fav_attr = book.is_fav ? "1" : "0";
                    const fav_prompt = book.is_fav ? "Remove from favorites" : "Add to favorites";

                    const series_html = book.series_name ?
                        `<div><a title="${this.escapeHtml(book.series_full)}" href="${this.escapeHtml(book.series_link)}">${this.escapeHtml(book.series_full)}</a></div>` :
                        "";

                    const author_link = book.author_sort ?
                        `?${new URLSearchParams({query: book.author_sort}).toString()}` :
                        "";

                    const download_html = book.download_formats
                        .map((fmt) => {
                            const label_class = fmt.format === "EPUB" ? "label-success" : "label-primary";
                            return `<li><a target="_blank" href="backend.php?op=download&id=${fmt.id}">Download: <span class="label ${label_class}">${fmt.format}</span></a></li>`;
                        })
                        .join("");

                    const cell = $(`<div class="col-xxs-6 col-xs-3 col-sm-3 col-md-2" id="cell-${book.id}">
                        ${book.read_link ?
                            `<a class="thumbnail ${thumb_class}" href="${book.read_link}">` :
                            `<span class="thumbnail ${thumb_class}">`}
                            <img style="display : none" data-book-id="${book.id}" data-cover-link="${book.cover_link}">
                        ${book.read_link ? "</a>" : "</span>"}
                        <div class="caption">
                            <div title="${this.escapeHtml(book.title)}" class="${title_class}">
                                ${book.read_link ?
                                    `<a href="${book.read_link}">${this.escapeHtml(book.title)}</a>` :
                                    this.escapeHtml(book.title)}
                            </div>
                            ${series_html}
                            <div><a title="${this.escapeHtml(book.author_sort)}" href="${this.escapeHtml(author_link)}">${this.escapeHtml(book.author_sort)}</a></div>
                        </div>
                        <div class="dropdown" style="white-space : nowrap">
                            <a href="#" data-toggle="dropdown" role="button">More...<span class="caret"></span></a>
                            <ul class="dropdown-menu" aria-labelledby="dLabel">
                                <li><a href="#" class="summary_link" data-book-id="${book.id}">Summary</a></li>
                                <li><a href="#" class="fav_item" data-is-fav="${fav_attr}" data-book-id="${book.id}">${fav_prompt}</a></li>
                                ${book.epub_id ? `<li><a href="#" data-book-id="${book.id}" class="offline_dropitem"></a></li><li class="divider"></li>` : ""}
                                ${download_html}
                            </ul>
                        </div>
                    </div>`);

                    books.append(cell);
                });

                this.showCovers();
                this.updateOfflinePrompts();

                $(".summary_link").on('click', (e) => {
                    e.preventDefault();
                    this.showSummary(e.currentTarget);
                });

                $(".fav_item").on('click', (e) => {
                    e.preventDefault();
                    this.toggleFavorite(e.currentTarget);
                });

                $(".offline_dropitem").on('click', async (e) => {
                    e.preventDefault();
                    const bookId = e.currentTarget.getAttribute("data-book-id");
                    const cacheId = "epube-book." + bookId;
                    const book = await localforage.getItem(cacheId);

                    if (book) {
                        this.remove(bookId, () => {
                            this.updateOfflinePrompt(e.currentTarget);
                        });
                    } else {
                        this.get(bookId, () => {
                            this.updateOfflinePrompt(e.currentTarget);
                        });
                    }
                });
            }

            this.updateIndexPagination(data);
        }).fail((xhr) => {
            if (xhr.status === 401) {
                window.location.href = "login.php";
            }
        });
    }

    updateIndexPagination(data) {
        const prevLi = $(".pager .previous");
        const nextLi = $(".pager .next");
        const pagerInfo = $(".pager .pager-info");

        const prevParams = new URLSearchParams({
            mode: this.index_mode,
            query: this.index_query,
            offset: String(this.index_offset - 60),
        });
        const nextParams = new URLSearchParams({
            mode: this.index_mode,
            query: this.index_query,
            offset: String(this.index_offset + 60),
        });

        if (this.index_offset > 0) {
            prevLi.removeClass("disabled");
            prevLi.find("a").attr("href", "?" + prevParams.toString());
        } else {
            prevLi.addClass("disabled");
            prevLi.find("a").attr("href", "#");
        }

        if (data.books && data.books.length >= 60) {
            nextLi.removeClass("disabled");
            nextLi.find("a").attr("href", "?" + nextParams.toString());
        } else {
            nextLi.addClass("disabled");
            nextLi.find("a").attr("href", "#");
        }

        const limit = data.limit || 60;
        const total = data.total || 0;
        const currentPage = Math.floor(this.index_offset / limit) + 1;
        const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;

        pagerInfo.find("span").text(`Page ${currentPage} of ${totalPages}`);
    }

    escapeHtml(str) {
        if (!str) return "";
        const div = document.createElement("div");
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    async search() {
        const query = $(".search_query").val();

        await localforage.setItem("epube.search-query", query);

        this.populateOfflineList();

        return false;
    }

    async removeAll() {
        if (confirm("Remove all downloaded books?")) {

            const promises = [];

            localforage.iterate(function(value, key/*, i*/) {
                if (key.match("epube-book")) {
                    promises.push(localforage.removeItem(key));
                }
            });

            await Promise.all(promises);

            this.populateOfflineList();
        }
    }

    populateOfflineList() {
        let query = this.urlParam("query");

        if (query) query = String(query).toLowerCase();

        const books = $("#books_container");
        books.html("");

        localforage.iterate((value, key/*, i*/) => {
            if (key.match(/epube-book\.\d{1,}$/)) {

                Promise.all([
                    localforage.getItem(key),
                    localforage.getItem(key + ".cover"),
                    localforage.getItem(key + ".lastread"),
                    localforage.getItem(key + ".book")
                ]).then((results) => {

                    if (results[0] && results[3]) {
                        const info = results[0];

                        if (query) {
                            const match =
                                (info.series_name && info.series_name.toLowerCase().match(query)) ||
                                (info.title && info.title.toLowerCase().match(query)) ||
                                (info.author_sort && info.author_sort.toLowerCase().match(query));

                            if (!match) return;
                        }

                        let cover = "";

                        if (results && results[1]) {
                            cover = URL.createObjectURL(results[1]);
                        }

                        let in_progress = false;
                        let is_read = false;

                        const lastread = results[2];
                        if (lastread) {
                            in_progress = lastread.page > 0;
                            is_read = lastread.total > 0 && lastread.total - lastread.page < 5;
                        }

                        const thumb_class = is_read ? "read" : "";
                        const title_class = in_progress ? "in_progress" : "";

                        const series_link = info.series_name ? `<div><a class="series_link" href="#">${info.series_name + " [" + info.series_index + "]"}</a></div>` : "";

                        const cell = $(`<div class="col-xxs-6 col-xs-4 col-sm-3 col-md-2" id="cell-${info.id}">
                            <a class="thumbnail ${thumb_class}" href="read.html?id=${info.epub_id}&b=${info.id}">
                                <img style="display : none">
                            </a>
                            <div class="caption">
                                <div><a class="${title_class}" href="read.html?id=${info.epub_id}&b=${info.id}">${info.title}</a></div>
                                <div><a class="author_link" href="#">${info.author_sort}</a></div>
                                ${series_link}
                            </div>
                            <div class="dropdown" style="white-space : nowrap">
                                <a href="#" data-toggle="dropdown" role="button">More...<span class="caret"></span></a>
                                <ul class="dropdown-menu">
                                    <li><a href="#" class="offline_summary" data-book-id="${info.id}">Summary</a></li>
                                    <li><a href="#" class="remove_offline_data" data-book-id="${info.id}">Remove offline data</a></li>
                                </ul>
                            </div>
                        </div>`);

                        $(cell).find(".offline_summary").on('click', (e) => {
                            e.preventDefault();
                            this.showSummary(e.currentTarget);
                        });

                        $(cell).find(".remove_offline_data").on('click', (e) => {
                            e.preventDefault();
                            this.removeFromList(e.currentTarget);
                        });

                        if (cover) {
                            cell.find("img")
                                .css("background-image", "url(" + cover + ")")
                                .fadeIn();
                        } else {
                            cell
                                .fadeIn();
                        }

                        cell.find(".series_link")
                            .attr("title", info.series_name + " [" + info.series_index  + "]")
                            .attr("href", "offline.html?query=" + encodeURIComponent(info.series_name));

                        cell.find(".author_link")
                            .attr("title", info.author_sort)
                            .attr("href", "offline.html?query=" + encodeURIComponent(info.author_sort));

                        books.append(cell);
                    }
                });
            }
        });
    }

}
