'use strict';

/* global EpubeApp $ jQuery localforage */

let Reader;
let App;

jQuery(() => {
	Reader = parent.__get_reader();
	App = parent.__get_app();

	$(window).on("swipeleft", function() {
		console.log('swipe left');

		Reader.Page.next();
	});

	$(window).on("swiperight", function() {
		console.log('swipe right');

		Reader.Page.prev();
	});

	$(window).on("doubletap", function(evt) {
		const sel = getSelection().toString().trim();

		if (sel.match(/^$/)) {
			Reader.toggleFullscreen();
		}
	});

	$(window).on("click tap", function(evt) {
		if (evt.button == 0) {

			if ($(".modal").is(":visible"))
					return;

			if (typeof EpubeApp != "undefined")
				EpubeApp.toggleActionBar();
			else
				Reader.showUI(true);
		}
	});

	$(window).on("mousedown", function() {
		$(window).off("swipeleft swiperight");
	});

	$(window).on("wheel", async function(evt) {
		if (await localforage.getItem("epube.enable-wheel")) {
			if (evt.originalEvent.deltaY > 0) {
				Reader.Page.next();
			} else if (evt.originalEvent.deltaY < 0) {
				Reader.Page.prev();
			}
		}
	});

	let selectionChangeTimeout = null;

	$(document).on("selectionchange", function() {
		if (!App.isOnline()) return;

		window.clearTimeout(selectionChangeTimeout);

		selectionChangeTimeout = window.setTimeout(function() {
			const sel = getSelection().toString().trim();

			if (sel.match(/^[\w­]+$/)) {
				Reader.lookupWord(sel, function() {
					if (typeof EpubeApp != "undefined")
						EpubeApp.showActionBar(false);

					getSelection().removeAllRanges();
				});
			}
		}, 250);

	});

});

