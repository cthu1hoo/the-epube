// @ts-check

'use strict';

/* global $ */

/**
 * @param {string} token
 */
/* eslint-disable-next-line no-unused-vars */
function setupCsrfPrefilter(token) {
    console.log('setting prefilter for token', token);

    /* eslint-disable no-unused-vars */
    $.ajaxPrefilter((options, originalOptions, jqXHR) => {
        if (originalOptions.type !== 'post' || options.type !== 'post') {
            return;
        }

        const datatype = typeof originalOptions.data;

        if (datatype == 'object')
            options.data = $.param($.extend(originalOptions.data, {"csrf_token": token}));
        else if (datatype == 'string')
            options.data = originalOptions.data + "&csrf_token=" + encodeURIComponent(token);

        console.log('>>>', options);
    });
}
