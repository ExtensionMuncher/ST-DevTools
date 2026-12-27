# F12 — Developer Tools for SillyTavern

F12 brings an in-page developer console to SillyTavern, powered by [Eruda](https://github.com/liriliri/eruda). Inspect errors, network activity, page elements, and other browser-side diagnostics without leaving SillyTavern or opening desktop browser developer tools.

Designed especially for mobile users and extension developers who access SillyTavern remotely, F12 stays out of the way during normal chats and keeps session diagnostics available when something goes wrong.

## Features

- **Developer console:** Inspect console output, errors, warnings, and JavaScript diagnostics.
- **Page inspection:** Explore DOM elements, loaded sources, network activity, browser storage, and page information through Eruda.
- **Session logs:** Independently capture console messages, window errors, and unhandled promise rejections while the interface is closed.
- **Search and filtering:** Filter session logs by severity or case-insensitive keywords.
- **Diagnostic exports:** Export matching session logs as TXT or JSON, with common credential redaction enabled by default.
- **Flexible layouts:** Switch between bottom docking, right docking, and full-screen inspection. Right docking uses the full viewport width on narrow screens.
- **Unobtrusive controls:** Access F12 from the Extensions settings panel. The optional floating shortcut is disabled by default.
- **Local operation:** Eruda is bundled with the extension; no CDN, LLM connection, API key, or separate server plugin is required.

## Installation

1. Download and extract the F12 release ZIP.
2. Place the extracted `F12` folder in your SillyTavern third-party extensions directory (typically `data/default-user/extensions/` for the default user). The `manifest.json` file should be directly inside the `F12` folder.
3. Reload SillyTavern and ensure F12 is enabled in the Extensions panel.

For a multi-user installation, use the extensions directory associated with your SillyTavern user profile. Keep the bundled `vendor` directory intact.

## Usage

Open SillyTavern's **Extensions** settings panel and expand **F12 Console**.

| Control | Description |
| --- | --- |
| **Open DevTools** | Opens the Eruda developer tools interface. |
| **Session logs** | Opens the independent diagnostic viewer and displays the number of errors captured since the last clear. |
| **Floating shortcut** | Toggles an on-screen shortcut for opening DevTools. Off by default; resets when the page reloads. |

### Developer tools

Eruda provides six tools: Console, Elements, Network, Resources, Sources, and Info. Use the docking controls to choose Bottom, Right, or Full screen. Select **Close** to hide DevTools without stopping session capture.

Docking overlays the SillyTavern interface rather than resizing the underlying chat. The layout resets when the page reloads.

### Session diagnostics

The session viewer is separate from Eruda and remains useful even if Eruda fails to initialize. It captures `log`, `info`, `debug`, `warn`, and `error` messages, along with window errors and unhandled promise rejections.

Use the severity dropdown and search field to narrow the displayed logs. **Export TXT** and **Export JSON** save the matching entries to a local file. **Clear captured logs** resets the independent buffer and its counters.

## Performance and privacy

F12's independent session buffer retains up to 500 entries and approximately 2 MiB of diagnostic previews, whichever limit is reached first. Older entries are evicted automatically. Object previews are bounded, and capture-driven viewer updates are throttled to reduce unnecessary processing.

These limits apply to the independent session buffer, not Eruda's internal storage or total browser memory. Captured session logs are kept in memory and discarded when the page reloads. F12 does not automatically upload diagnostic data.

**Review diagnostic exports before sharing them.** Common credential redaction is enabled by default for exports, but it is best-effort and does not anonymize logs or guarantee removal of secrets. Chat content, prompts, personal information, and provider metadata may remain. The local viewer displays unredacted previews. Disabling export redaction requires confirmation.

## Compatibility and limitations

F12 is a page-level debugging utility, not a replacement for privileged Chromium DevTools. It cannot inspect the browser process, other tabs, or SillyTavern's server terminal directly. Capture begins when the extension loads, so earlier startup messages may be unavailable. Large diagnostic values may be truncated.

F12 is intended for desktop and mobile browsers, including remote SillyTavern access. Physical mobile devices and Tailscale configurations have not been independently verified for this build. The v0.1.6 interface changes have not yet undergone live SillyTavern verification.

### Troubleshooting

- **F12 Console is missing:** Verify that the extension is enabled, that `manifest.json` is in the correct folder, and reload SillyTavern.
- **DevTools is unavailable:** Check that the bundled `vendor/eruda.js` file is present and accessible. A custom Content Security Policy that blocks blob scripts may prevent Eruda from loading. Session logs can still be used independently; do not weaken browser security settings simply to enable F12.
- **Reporting an issue:** Include your SillyTavern and F12 versions, browser, device, reproduction steps, and relevant reviewed diagnostic logs. For remote access issues, mention how you connect to SillyTavern.

## Credits

Developed by **ExtensionMuncher** for SillyTavern.

Powered by [Eruda 3.4.3](https://www.npmjs.com/package/eruda/v/3.4.3), distributed under the MIT license. The bundled upstream license is available in [`vendor/LICENSE`](vendor/LICENSE).

F12 is an independent third-party extension and is not an official SillyTavern or Chromium developer tools product.
