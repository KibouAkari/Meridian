# Contributing to Meridian

Install Node.js 24, run `npm ci`, then start the atlas with `npm start`. The local server and Vercel use the same feed handler.

Run `npm test` and `npm run build` before opening a pull request. For interface changes, check the affected page at desktop and mobile widths. For map changes, check flight selection in the atlas, globe, and tilted Earth views.

A new data provider should identify its operator, attribution, permitted use, update interval, and failure behavior in [the source register](docs/SOURCES.md). Record whether positions are observed or estimated, timestamps come from the operator or browser, and a camera entry represents an installation or a view. Keep API keys server side.
