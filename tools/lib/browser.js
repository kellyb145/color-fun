// Playwright helper shared by the tools. Set NODE_PATH to a folder that holds playwright.
// Uses the Chrome that is already on this computer, so no browser download is needed.
const { chromium } = require('playwright');
exports.launch = () => chromium.launch({ channel: 'chrome' });
