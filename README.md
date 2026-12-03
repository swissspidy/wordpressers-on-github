# WordPressers on GitHub

Show WordPress.org profiles for users on GitHub. Makes it very easy to find WordPress contributors on WordPress.org if they use different usernames on the two platforms.

Everywhere you see their username on GitHub, you'll see a small WordPress logo with a link to their WordPress.org profile next to it. Hover over the logo to quickly see their username in a tooltip. Similarly, visit someone's GitHub profile and a link to their WordPress.org profile will appear in their bio.

On pull requests with a WordPress Props Bot comment, opening the merge confirmation box automatically inserts the contributor attribution lines into the merge commit description (clearing the default commit list on squash merges, with an inline Undo toggle).

## Download

* [Download for 🦊 Firefox](https://addons.mozilla.org/en-US/firefox/addon/wordpressers-on-github/)
* [Download for Google Chrome](https://chromewebstore.google.com/detail/wordpressers-on-github/hgomfjikakokcbkjlfgodhklifiplmpg)
* (Safari version coming soon)

## Examples

<img width="365" alt="Single Commit" src="https://github.com/WordPress/wordpress-develop/assets/841956/b04ce814-1ad5-4a41-ac7a-f2ecf16fe66f">

<img width="383" alt="Pull Request" src="https://github.com/WordPress/wordpress-develop/assets/841956/c525b1c2-43bb-4ef1-b54e-275ad322470b">

<img width="354" alt="Profile" src="https://github.com/swissspidy/wordpressers-on-github/assets/841956/a0ff7fd6-8b09-4f28-87d3-1c5237e13fdb">

## Development

All browser versions are built from a single TypeScript codebase in `src`, so
a fix only ever has to be made once.

| Path | Contents |
| --- | --- |
| `src` | Extension sources. `background.ts` and `content-script.ts` are the entry points, everything else lives in `src/lib`. `wp-logo.svg` is the badge shown next to a username, inlined into the bundle at build time so it can follow GitHub's theme. |
| `assets` | Extension icons and translations, copied into every build as-is. The icons are PNG rather than SVG, which Chrome manifest icons do not support. |
| `manifests` | `base.json` holds what all browsers share; `chrome.json`, `firefox.json`, and `safari.json` add what differs between browsers and manifest versions. The version comes from `package.json`. |
| `scripts` | Build tooling. |
| `tests` | Unit tests, plus an end-to-end test in `tests/e2e` that loads the built extension into Chromium. |

Install the dependencies with `npm install`, then:

```sh
npm run build       # Build all extensions into build/
npm run dev         # Same, rebuilding as files change
npm run package     # Build, then zip each target up for the extension stores
npm test            # Run the unit tests
npm run test:watch  # Run the unit tests as files change
npm run test:e2e    # Build, then run the extension in Chromium
npm run lint:js     # Lint
npm run lint:types  # Type-check
npm run format      # Format
```

The end-to-end test drives a real browser, so it needs one installed once:

```sh
npx playwright install chromium
```

### Running the development version

In Google Chrome:

1. Run `npm run build`.
2. Visit `chrome://extensions`.
3. Select `Developer mode` in the upper right corner.
4. Click on `Load unpacked`.
5. Select the `build/chrome` directory.
6. Visit a GitHub repository such as <https://github.com/WordPress/wordpress-develop/> and browse through pull requests.

In Firefox:

1. Run `npm run build`.
2. Visit `about:debugging#/runtime/this-firefox`.
3. Click on `Load Temporary Add-on…`.
4. Select the `build/firefox/manifest.json` file.
5. Visit a GitHub repository such as <https://github.com/WordPress/wordpress-develop/> and browse through pull requests.

In Safari (macOS 26 / Safari 26+):

1. Run `npm run build`.
2. Open `Safari > Settings > Advanced` and enable `Show features for web developers`.
3. Open `Safari > Settings > Developer` and click `Add Temporary Extension…`.
4. Select the `build/safari` directory and grant access to `github.com` and `profiles.wordpress.org`.
5. Visit a GitHub repository such as <https://github.com/WordPress/wordpress-develop/> and browse through pull requests.

To wrap the Safari build in a macOS/iOS Xcode project locally:

```sh
npm run build
xcrun safari-web-extension-packager \
  --project-location build/safari-xcode \
  --app-name "WordPressers on GitHub" \
  --bundle-identifier com.pascalbirchler.wordpressers-on-github \
  build/safari
```

Alternatively, run `npm run package` and upload `build/wordpressers-on-github-safari-<version>.zip` to App Store Connect's Safari Web Extension Packager to build for TestFlight and the App Store without Xcode.
