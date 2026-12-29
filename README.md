<p align="center"><img src="assets/social-banner.png" alt="SpecLens: bookmark counts on X posts, plus a Bookmarks column in Analytics" width="840"></p>

# SpecLens

**English** · [Español](README.es.md)

SpecLens is a browser extension that shows how many times a post on X was bookmarked. The number sits beside the bookmark icon, and X Analytics gets its own Bookmarks column.

Beta 0.5.7, for Brave and Chrome on desktop. Made by [@spectraaldev](https://x.com/spectraaldev).

[Install](#install) · [Use it](#use-it) · [Settings](#settings) · [Limits](#limits) · [Privacy](#privacy) · [Beta notes](docs/BETA-0.5.7.md) · [License](#license)

## What it adds

- **On posts:** the bookmark count, next to the bookmark icon.
- **In Analytics > Content:** a Bookmarks column to the right of Reposts.
- **A panel to explore your posts:** click the column header to search, set a minimum number of bookmarks, sort by bookmark rate, or keep only the posts with more bookmarks than likes.

Bookmark rate is bookmarks divided by impressions. SpecLens is available in English and Spanish.

## Install

You load this beta by hand.

1. Download `SpecLens-0.5.7.zip` from [Releases](../../releases) and unzip it into a folder you plan to keep.
2. Open `brave://extensions` or `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the folder that contains `manifest.json`.
5. Reload any X tabs you already had open.

If you have the earlier version, called `Guardados · X`, turn it off first. The two don't run together in the same tab.

You need a browser based on Chromium 111 or later. The extension only runs on `x.com`.

**To update:** replace the files in that folder, reload SpecLens on the extensions page, then reload X.

**To uninstall:** remove SpecLens on the extensions page and delete the folder.

## Use it

1. Browse X as usual. Counts appear beside the bookmark icon.
2. Open Analytics > Content on X and scroll until the posts you care about have loaded.
3. Click **Bookmarks** at the top of the column to open the panel. Press Escape to close it.

To see posts with more bookmarks than likes, choose the **More than likes** filter.

## Settings

Click the SpecLens icon in the toolbar to:

- turn the counter in the feed and the Analytics column on or off separately
- show the numbers in X's own color or in mint green
- set the language to automatic, Spanish or English

## Limits

- SpecLens only knows about posts X has already loaded in that tab. It doesn't fetch the rest of your history.
- A dash (`—`) means there is no figure for that post. It doesn't mean zero.
- Totals and rankings cover the loaded posts, not your whole account.
- Some Analytics rows are matched by their text. If the match isn't clear, you get a dash.
- X changes its site often, and a change can break the counter or the column.
- It shows how many bookmarks a post has. It can't tell you who bookmarked it.

## Privacy

SpecLens reads the post data X has already sent to your tab and shows it on the page. It asks X for nothing extra, sends nothing to any server, and doesn't store your posts.

It uses one permission, `storage`, to keep your settings in this browser.

## Report a problem

Open an issue in this repository with:

- your browser and its version
- the page: feed, single post or Analytics > Content
- what you expected and what you saw
- a screenshot, with anything private covered

## License

You can download, install and use SpecLens for free. The source is in [`extension/`](extension) so you can read it, but SpecLens is not open source: changing or redistributing it needs prior written permission. See [LICENSE](LICENSE) for the full terms. Third-party material keeps its own licenses.

## Credits

Inspired by [ViewKeeper](https://github.com/sergimcc/X-views-keeper), by Sergi, and [Tweet Views Back](https://github.com/markyy8/tweet-views-back), by markyy8. See [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

SpecLens is an independent project. It is not affiliated with X, Brave or Google.
