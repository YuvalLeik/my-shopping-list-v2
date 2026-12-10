# רשימת קניות ← שופרסל (Chrome extension)

Fills your Shufersal Online cart from the shopping list, inside your own
Chrome tab where you are already signed in to Shufersal.

## How it works

1. In the app, on the shopping screen, press **לשופרסל**.
2. A Shufersal Online tab opens. The extension shows a banner:
   "25 פריטים מהרשימה…" → press **הוסיפו לסל**.
3. It searches each item (saved barcode first, otherwise by name) and adds it
   to your cart. Weighed produce and anything not found are listed for you to
   add by hand; items matched by name are listed so you can glance at them.
4. Press **לסל ולבחירת משלוח**, pick the delivery slot and pay, as usual.

## Security

- **No passwords, no stored sessions.** It works in the Shufersal tab you are
  already signed in to. Nothing about your Shufersal account leaves that tab.
- **Read-only, 10-minute list link.** The app hands over the list as a signed
  link that expires after 10 minutes and can only read that list's item names,
  quantities and barcodes. It travels in the URL fragment (`#…`), which is
  never sent to Shufersal's servers, and the extension removes it from the
  address bar before Shufersal's page scripts run.
- **One use.** The link is discarded when you press "הוסיפו לסל" or close the
  banner or tab.
- **Narrow permissions.** It runs only on `www.shufersal.co.il/online/*`, talks
  only to the app's own addresses (production, localhost and this project's
  Vercel preview addresses, checked in `background.js`), and only calls
  Shufersal's product search and add-to-cart. It never opens checkout,
  payment or account pages.
- It only adds; it never removes or changes what is already in your cart.

## Install (once, on the computer's Chrome)

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Choose this folder: `extension/shufersal-cart`.
5. The extension "רשימת קניות ← שופרסל" appears in the list. Done.

After pulling a new version of this folder, press the ↻ (reload) icon on the
extension's card in `chrome://extensions`.

## Phones (iPhone and Android)

Phone browsers can't run extensions, so phones use a bookmark named
**מלא סל** that loads `public/shufersal-fill.js` from the app into the
Shufersal Online page the app opened. Same code, same rules (it reads the
list only from the app it was loaded from; the list link is kept for that tab
only, for 10 minutes, and used once). Setup steps are in the app at
`/shufersal-setup` (linked from the Shufersal panel on the shopping screen).

The filled cart belongs to the Shufersal account, so delivery and payment can
then be done in the Shufersal app too.

## Develop

- `extension/shufersal-cart/` holds the shared code: `match.js` (product
  choice), `core.js` (Shufersal calls + banner), then `content.js` +
  `background.js` (extension) or `bookmark.js` (phone).
- After changing any of them run `node scripts/build-shufersal-fill.mjs` to
  rebuild `public/shufersal-fill.js` (`--check` fails if it is out of date).
- `node extension/shufersal-cart/match.test.cjs` checks the product matching;
  `node extension/shufersal-cart/bookmark.test.cjs` runs the phone script's flows.
- Allowed app addresses are in `manifest.json` (`host_permissions`) and
  `background.js` (`APP_ORIGINS`); keep the two lists the same.
