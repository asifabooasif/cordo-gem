# Gem ERP – Android app

The Android app is a **Trusted Web Activity**: it opens your published Gem ERP (for example
`https://asifabooasif.github.io/cordo/`) full screen, with its own icon, splash screen and notifications, using
Chrome's engine. Google sign-in, Firestore sync, the camera scanner, fingerprint unlock and offline use all work
exactly as on the web. When you push an update to GitHub, every phone gets it the next time the app opens –
you never rebuild the app for normal changes.

You need: the Chrome browser on the phone (it is on almost every Android phone) and Android 5 or newer.

---

## 1. One time: create the signing key

Every Android app is signed. Updates must be signed with the **same key**, so the key is made once and kept.

1. GitHub → your repository → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `ANDROID_KEY_PASSWORD`
   - Value: a long password you invent (at least 12 characters). Write it down somewhere safe.
2. **Actions → Build Android app → Run workflow** (leave the address empty) → **Run workflow**.
3. When the run is green, open it. Download **android-signing-key** (kept for 3 days only) and save both files
   somewhere safe, **not** in the repository.
4. New repository secret again:
   - Name: `ANDROID_KEYSTORE_BASE64`
   - Value: the whole text inside `ANDROID_KEYSTORE_BASE64.txt`.

From now on every build uses your key. Losing the key (or the password) means a new app that cannot update the old one.

> If you run the workflow without any secrets, you get a **test build** with a throw-away key: it installs and
> works, but a later build cannot update it.

## 2. Build the app (any time)

**Actions → Build Android app → Run workflow.** After about 5 minutes download **gem-erp-android**:

| File | What it is |
|---|---|
| `gem-erp.apk` | Install directly on phones (send it by WhatsApp / Drive, tap it, allow "install unknown apps" once). |
| `gem-erp.aab` | Upload to the Google Play Console. |
| `assetlinks.json` | Proves the website and the app belong together (step 3). |
| `BUILD-INFO.txt` | Address, package name, version and key fingerprint. |

The workflow also runs by itself when anything in `android/` changes.

## 3. One time: remove the browser bar (Digital Asset Links)

Until this is done the app works but shows a small address bar at the top.

Android looks for the file at the **root of the domain**: `https://asifabooasif.github.io/.well-known/assetlinks.json`.
Your app lives in `/cordo/`, so the file must go into your *user site* repository:

1. Create (or open) the repository named exactly **`asifabooasif.github.io`** (public). Settings → Pages → deploy from the `main` branch.
2. Add the file `.well-known/assetlinks.json` with the content from the build download.
3. Add an empty file named `.nojekyll` at the top of that repository (otherwise GitHub Pages hides folders starting with a dot).
4. Check it opens in a browser: `https://asifabooasif.github.io/.well-known/assetlinks.json`
5. On the phone: uninstall and reinstall the app (or clear its data). The address bar is gone.

If you also publish on Google Play with **Play App Signing**, Play re-signs the app with its own key. Copy the
**SHA-256** shown in Play Console → *Setup → App signing* and add it to `sha256_cert_fingerprints` in the same file
(the list can hold both fingerprints).

## 4. Google Play (optional)

1. Play Console ($25 once) → **Create app** → upload `gem-erp.aab` to *Internal testing* first.
2. Fill in the store listing (icon 512×512 is in `icons/icon-512.png`), privacy policy and content rating.
3. Add Play's SHA-256 to `assetlinks.json` (step 3). Promote to Production when happy.

Each new upload needs a higher version code: the workflow uses the run number, so just run it again.

## Changing the address or the package name

- Different address (your own domain later): type it in the **url** box when you run the workflow, and publish
  `assetlinks.json` on that domain's `/.well-known/`.
- The package name is made from your GitHub user name (`io.github.<user>.gemerp`). Do not change it after
  publishing: a new package name is a different app.

## Building by hand (optional)

Install Android Studio, open the `android/` folder, set `twaHost`, `twaPath` and `appId` in `gradle.properties`,
run `python tools/android-icons.py` once (needs Pillow) to make the icons, then *Build → Generate Signed App Bundle / APK*.
