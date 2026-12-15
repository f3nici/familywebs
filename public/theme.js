// Applies the saved Auto / Light / Dark choice before the page paints, so a
// dark page never flashes light. A file, not inline, for the CSP.
(function () {
    try {
        var choice = localStorage.getItem('familyTreeTheme');
        if (choice === 'light' || choice === 'dark') document.documentElement.setAttribute('data-theme', choice);
    } catch {
        // Storage blocked: follow the device.
    }
})();
