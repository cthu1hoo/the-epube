// Pre-paint night mode for pages without their own theme boot (index, offline, login).
// The reader (read.html) sets its theme from the ?night= param in reader.ts instead.
(function() {
    'use strict';

    function apply_night_mode(is_night) {
        document.documentElement.classList.toggle("theme-dark", is_night);
    }

    if (window.matchMedia) {
        const mql = window.matchMedia('(prefers-color-scheme: dark)');

        mql.addEventListener("change", () => {
            apply_night_mode(mql.matches);
        });

        apply_night_mode(mql.matches);
    }
})();