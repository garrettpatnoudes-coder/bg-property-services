# B&G Property Services — 15-Minute Launch & Operations Setup Guide

Everything in this folder runs for **$0/month** with **zero coding, zero `npm`, and zero build tools**. Follow Steps 1–6 in order and your live booking website, automated Google Sheets dispatch ledger, instant email alerts, and Facebook launch graphics will all be ready in about 15 minutes.

---

## Prerequisites & What's in This Folder

### What You Need Before Starting
- Your business Google account signed in: **`bgsnowoswego@gmail.com`**
- **Google Chrome** on a laptop or desktop (used for setup and exporting crisp Facebook PNG graphics)
- A free **Netlify** account (we'll create it in 30 seconds during Step 4 using `bgsnowoswego@gmail.com`)
- Any plain text editor to edit `config.json` (Notepad on Windows, VS Code, or TextEdit in Plain Text mode on Mac — *never* use Microsoft Word or Google Docs to edit `.json` files!)

### Folder Overview (`bg-property-services/`)
```text
bg-property-services/
├── index.html                 # Main mobile-first website, quote calculator & 60-second booking form
├── styles.css                 # Navy/white/glacier-blue visual styling & responsive layout
├── app.js                     # Live Oswego weather pricing, quote math, webhook submit & SMS fallback
├── config.json                # Your single control file (phone, live URL, webhook URL, storm switches, Stripe)
├── gas/
│   └── Code.gs                # Google Sheets setup script + live booking receiver + instant email alerts
├── assets/
│   ├── logo-primary.svg       # Horizontal B&G logo for light backgrounds
│   ├── logo-white.svg         # Horizontal B&G logo for dark navy headers & banners
│   ├── logo-icon.svg          # 512x512 circular-safe monogram for Facebook Profile Photo & browser favicon
│   ├── fb-cover.html          # Exact 851x315px Facebook Cover Photo generator
│   └── fb-pricing-card.html   # Exact 1080x1080px Facebook Feed Pricing Graphic generator
├── MARKETING_AND_OPS.md       # Copy-paste Facebook/Nextdoor posts, SMS scripts, voicemail & operator SOPs
└── SETUP.md                   # This launch guide
```

---

## Step 1 — Set Up Google Sheet & Apps Script (`gas/Code.gs`)

This creates your 3-tab dispatch tracker and profit ledger automatically and connects instant booking emails to `bgsnowoswego@gmail.com`.

1. Open Chrome and make sure you are signed into **`bgsnowoswego@gmail.com`** (tip: use a dedicated Chrome profile for B&G so you don't accidentally authorize under a personal school Gmail!).
2. Go to [sheets.new](https://sheets.new) to create a blank Google Sheet.
3. Click **"Untitled spreadsheet"** at the top-left and rename it:
   ```text
   B&G Property Services — Dispatch & Ledger
   ```
4. In the top menu bar, click **`Extensions → Apps Script`**. A new Apps Script editor tab opens.
5. Click **"Untitled project"** at the top-left and rename it `B&G Dispatch Backend`.
6. Inside the editor (`Code.gs`), select all default text (`function myFunction() {}`) and **delete it completely**.
7. Open `gas/Code.gs` from your `bg-property-services` folder in a text editor, press `Ctrl+A` (`Cmd+A` on Mac) to select everything, copy it, and **paste the entire file** into the Apps Script editor.
8. Press **`Ctrl+S`** (`Cmd+S` on Mac) or click the floppy-disk **Save** icon.
9. In the top toolbar dropdown (next to **Debug / Run**), select **`setupSheets`** and click **Run**.
10. **Approve Google's one-time security prompt** *(normal for personal scripts — Google shows this warning for any script you paste yourself)*:
    - Click **Review permissions**.
    - Select **`bgsnowoswego@gmail.com`**.
    - When you see *"Google hasn't verified this app"*, click **Advanced** (bottom-left).
    - Click **Go to B&G Dispatch Backend (unsafe)**.
    - Click **Allow**.
11. Wait 3–5 seconds until **Execution completed** appears at the bottom. Switch back to your Google Sheet tab and confirm all 3 formatted tabs now exist:
    - **`Active Jobs`** — 17 columns (`A`–`Q`) with dropdowns for `Status`, `Assigned To`, `Photo Proof`, plus auto-highlighting (`NO SALT` rows glow amber, `Paid` glows green, `New` glows light blue).
    - **`Crew & Payouts`** — 9 columns (`A`–`I`) with live 60/40 payout formulas and a guardrail warning if `Paid Out = Yes` without `Photo Verified = Yes`.
    - **`P&L Ledger`** — Live auto-summing summary (`Gross Revenue`, `Helper Payouts`, `Expenses`, `Net Profit`, `Garrett 50% Split`, `Braden 50% Split`, `Completed Unpaid Pipeline`) plus your mini **Expenses** log right below it starting on Row 11.
12. *(Recommended 10-second verification test)*: Back in Apps Script, change the toolbar function dropdown from `setupSheets` to **`testDoPost`** and click **Run**. Check your Google Sheet (`Active Jobs`) and your Gmail inbox (`bgsnowoswego@gmail.com`) — you should see a sample test row with a clickable **Open Satellite View** link in Column H and an instant `[NEW BOOKING]` email alert! Delete that test row from `Active Jobs` afterward so your real jobs start cleanly on Row 2.

---

## Step 2 — Deploy `Code.gs` as a Web App

Now turn your Apps Script into a live webhook URL so customer bookings flow straight from the website into your Google Sheet and Gmail.

1. In the Apps Script editor, click the blue **Deploy** button (top-right) → **New deployment**.
2. Next to *Select type*, click the **gear icon** and choose **Web app**.
3. Configure the 3 fields **exactly** like this:
   - **Description:** `v1 Live Booking Webhook`
   - **Execute as:** **`Me (bgsnowoswego@gmail.com)`**
   - **Who has access:** **`Anyone`**
     > **Why "Anyone"?** Homeowners submitting a quote on their iPhone aren't signed into your Google account. Setting this to **Anyone** allows your website to POST booking requests into your Sheet — it does **not** let anyone view or edit your Google Sheet or Gmail.
4. Click **Deploy**.
5. Copy the **Web app URL** that appears. It will look like:
   ```text
   https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxx/exec
   ```
   *(Verify it ends in **`/exec`**, NOT `/dev`!)*

---

## Step 3 — Wire Up `config.json`

Open `config.json` inside your `bg-property-services` folder in a plain text editor. It looks like this:

```json
{
  "businessName": "B&G Property Services",
  "phoneDisplay": "(630) 551-8737",
  "phoneRaw": "6305518737",
  "email": "bgsnowoswego@gmail.com",
  "websiteUrl": "https://bgpropertyservices.vercel.app",
  "webhookUrl": "",
  "manualSnowOverride": null,
  "earlyBirdOpen": true,
  "stripeLinks": {
    "enabled": false,
    "standard_1_2": "",
    "standard_3_4": "",
    "standard_5_6": "",
    "generalPayLink": ""
  }
}
```

### What to Edit Right Now
1. **`"webhookUrl"`:** Paste the Web app URL you copied in Step 2 right between the quotes:
   ```json
   "webhookUrl": "https://script.google.com/macros/s/YOUR_DEPLOYED_ID/exec",
   ```
2. **`"websiteUrl"`:** Keep `"https://bgpropertyservices.vercel.app"` for now. Right after Step 4, if Netlify/Cloudflare/Vercel gives you a different URL (or if you buy a custom domain later), update `"websiteUrl"` to match!
3. **Save `config.json`.** *(JSON rule: every text value must stay inside double quotes `"..."`, every line except the last in a block needs a trailing comma, and `null`, `true`, `false` must NOT have quotes around them.)*

### Optional: Setting Up Stripe Payment Links (`"stripeLinks"`)
You do **not** need Stripe to launch — you can leave `"enabled": false` and collect Zelle, Venmo, or Cash after texting bare-pavement photo proof.

Whenever you want an optional **"Pay Online Now"** card button on the booking confirmation screen:
1. Create a free Stripe account and go to **Payment Links** (`dashboard.stripe.com/payment-links`).
2. Create 4 Payment Links:
   - `standard_1_2` — Fixed `$50` ("1–2 Car Standard Snow Clearing")
   - `standard_3_4` — Fixed `$65` ("3–4 Car Standard Snow Clearing")
   - `standard_5_6` — Fixed `$85` ("5–6 Car Standard Snow Clearing")
   - `generalPayLink` — "Customer chooses what to pay" link (used automatically for storm multipliers, add-ons, or Extended Zone jobs; Oversized quotes never show a pay button until you measure and quote them).
3. Paste each `https://buy.stripe.com/...` URL into `config.json`, change `"enabled": false` to `"enabled": true`, save, and redeploy (Step 4).

---

## Step 4 — Deploy Live in 60 Seconds (`$0/month`)

### Option A — Netlify Drop (Easiest & Recommended)
1. Open [https://app.netlify.com/drop](https://app.netlify.com/drop) in Chrome.
2. Drag and drop your **entire `bg-property-services` folder** straight onto the drop box.
3. In ~15 seconds, Netlify publishes your site with free HTTPS!
4. **Important — Claim Your Site:** Click **Sign up / Claim site** (use `bgsnowoswego@gmail.com`) so Netlify keeps the site live permanently (unclaimed drops expire after 24 hours).
5. **Set Your Clean URL:** Go to **Site configuration → Site details → Change site name** and enter `bgpropertyservices` so your URL becomes `https://bgpropertyservices.vercel.app` *(if taken, use something clean like `bgsnowoswego` or `bgoswego`)*.
6. If your live URL is different from `https://bgpropertyservices.vercel.app`, update `"websiteUrl"` in your local `config.json`, save, open your site's **Deploys** tab in Netlify, and drag-and-drop your updated `bg-property-services` folder onto the deploy area to publish the update in 10 seconds.
7. **Live End-to-End Phone Test:** Open your live Netlify link on your phone, fill out a quick test booking (try checking *"Skip Ice Melt — New Concrete"* once too!), and hit submit. Confirm:
   - The confirmation screen shows a real `BG-XXXX` Job ID.
   - The booking appears in **`Active Jobs`** in Google Sheets with a clickable Satellite link and amber `NO SALT` highlight.
   - The formatted email lands in **`bgsnowoswego@gmail.com`**.
   - Delete your test row from `Active Jobs` when done!

### Free Alternatives (If You Prefer)
- **Cloudflare Pages:** Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Direct Upload**, name the project `bg-property-services`, drag-and-drop the folder, and deploy (`https://bg-property-services.pages.dev`).
- **Vercel:** Upload the folder to a GitHub repo and import it at [vercel.com/new](https://vercel.com/new) (Framework Preset: **Other**, Build Command: leave blank, Output Directory: `.`), or run `npx vercel --prod` from inside the `bg-property-services` folder.

---

## Step 5 — Export Your Facebook Cover & Pricing Card Graphics

You don't need Canva or Photoshop — both graphics are precision-built HTML canvases inside `assets/` that pull your live phone number and website URL straight from `config.json`.

### 1. Export the Facebook Cover Photo (`851 × 315px` PNG)
1. Open **`https://bgpropertyservices.vercel.app/assets/fb-cover.html`** *(or your chosen Netlify/custom domain)* in Google Chrome — using your live site ensures it loads your latest `config.json` automatically; opening the local file directly also works using the built-in `(630) 551-8737` defaults.
2. Notice the **"Show Mobile Safe Zone (640×312)"** toggle button outside the navy banner — you can click it to verify nothing gets cropped on mobile, then make sure the overlay is switched **OFF** before exporting!
3. Right-click directly inside the navy cover banner and click **Inspect** (or press `F12` on Windows / `Cmd + Option + I` on Mac).
4. In the DevTools **Elements** panel, click **`<div id="fb-cover">`** (hovering over it highlights **`851 × 315`**).
5. Open Chrome's DevTools Command Menu:
   - Windows / Chromebook: **`Ctrl + Shift + P`**
   - Mac: **`Cmd + Shift + P`**
6. Type **`Capture node screenshot`** and press **Enter**.
7. Chrome immediately downloads a pixel-perfect `851×315px` PNG — upload it directly as your Facebook Page Cover Photo!

### 2. Export the Facebook Pricing Card (`1080 × 1080px` PNG)
1. Open **`https://bgpropertyservices.vercel.app/assets/fb-pricing-card.html`** *(or your chosen domain)* in Chrome.
2. Right-click inside the square pricing card and click **Inspect**.
3. In the DevTools **Elements** panel, click **`<div id="pricing-card">`** (hovering over it highlights **`1080 × 1080`**).
4. Press **`Ctrl + Shift + P`** (Windows) or **`Cmd + Shift + P`** (Mac), type **`Capture node screenshot`**, and press **Enter**.
5. Upload the downloaded `1080×1080px` PNG alongside your Pinned Facebook Launch Post from `MARKETING_AND_OPS.md`!

### 3. Export Your Facebook Profile Picture (`assets/logo-icon.svg`)
`assets/logo-icon.svg` is a `512×512` circular-safe B&G monogram avatar designed so nothing gets clipped by Facebook's circular profile crop. Because Facebook requires PNG or JPG uploads rather than raw `.svg` files:
- **Fastest way in Chrome:** Open `assets/logo-icon.svg` in Chrome, resize/inspect the `<svg>` element (or drop `assets/logo-icon.svg` into any free converter like `svgtopng.com` at `512×512` or `1024×1024`), save as PNG, and upload as your Facebook Page Profile Picture.

---

## Step 6 — Storm-Day Controls (`manualSnowOverride` & `earlyBirdOpen`)

Everything you ever need to adjust on storm day lives in just **two lines** of `config.json`.

### 1. Live Weather & `manualSnowOverride`
By default (`null`), `app.js` queries the free Open-Meteo weather API for Oswego, IL (`41.6828, -88.3515`) every time a homeowner loads the site and auto-selects the right snow pricing tier. If real-world conditions on the ground don't match the forecast (for example, heavy drifting or wet slush), set `manualSnowOverride`:

| `manualSnowOverride` Value | Quotes Needed? | Effect on Live Website | When to Use |
| :--- | :---: | :--- | :--- |
| `null` | **No quotes** | Automatic live Oswego weather detection (defaults to Standard 2"–5" when dry) | **Default** — normal days & immediately after every storm |
| `"standard"` | Yes | Forces **`2"–5" Standard (1.0x)`** ($50 / $65 / $85) | Forecast over-predicted snowfall and ground accumulation is actually light/normal |
| `"heavy"` | Yes | Forces **`6"–9" Heavy (+35%)`** ($70 / $90 / $115) | Heavy 6"+ snow hits faster than forecast or deep drifts require slow passes |
| `"blizzard"` | Yes | Forces **`10"+ Storm (+65%)`** ($85 / $105 / $140) | Major 10"+ winter storm or severe wind-blown drifts |
| `"wet_slush"` | Yes | Auto-enables **`Wet / Heavy Slush (+$15)`** surcharge | Temps hovering 28°F–35°F turning snow into dense, heavy slush |

> **IMPORTANT POST-STORM REMINDER:** Always change `"manualSnowOverride"` back to bare **`null`** (no quotes!) and re-drop to Netlify right after a storm clears — otherwise your site will stay locked on Heavy/Blizzard pricing on a sunny day!

### 2. Controlling Morning Availability (`earlyBirdOpen`)
| `earlyBirdOpen` Value | What Homeowners See on Booking Form | When to Use |
| :--- | :--- | :--- |
| `true` | **`Early-Bird Priority (Before 8:00 AM)`** is selectable | **Weekends** and your **2-Week Winter Break** (while morning spots are still open) |
| `false` | Early-Bird shows **"Full / Next Storm Only"** (locked); site defaults everyone to **`Before-You-Get-Home (1:30 PM – 5:00 PM)`** | **School days** (Braden done ~12:50 PM, Garrett late arrival ~8:14 AM & done 1:30 PM), **Twin Oaks commercial snow shifts** (`0"`/`1"`/`2"` triggers), or once weekend morning slots fill up |

### How to Push a `config.json` Change in 30 Seconds
1. Edit `manualSnowOverride` and/or `earlyBirdOpen` in `config.json` and save.
2. Open your site in Netlify → click the **Deploys** tab → drag-and-drop the `bg-property-services` folder onto the upload box.
3. Refresh your website on your phone — `app.js` loads `config.json` with `cache: 'no-store'`, so updates appear immediately!

---

## Troubleshooting

### I edited `gas/Code.gs`, but the live site still runs the old script
Google Apps Script Web Apps stay pinned to the version you originally deployed until you publish a new version.
- **Fix:** In Apps Script, click **Deploy → Manage deployments → Edit (pencil icon)** → change **Version** to **New version** → click **Deploy**. *(Editing your existing deployment keeps the exact same `webhookUrl` so you don't have to touch `config.json`!)*

### Bookings show the "Send This Booking via Text" fallback instead of landing in Google Sheets
The website is designed so you **never lose a lead** even if Google Sheets is misconfigured — it falls back to a pre-filled text button to `(630) 551-8737`. If bookings aren't landing in `Active Jobs`:
1. Check `config.json`: verify `"webhookUrl"` is pasted inside quotes, ends in **`/exec`** (not `/dev`), and has no spaces before or after it.
2. In Apps Script, click **Deploy → Manage deployments** and confirm **Execute as** is `Me (bgsnowoswego@gmail.com)` and **Who has access** is **`Anyone`** (not "Only myself" or "Anyone with a Google account").
3. Test your webhook URL directly by pasting it into a browser address bar — you should see `{"ok":true,"service":"B&G Property Services Dispatch API"}`. If Google asks you to log in, **Who has access** is not set to **Anyone**.

### Opening `index.html` by double-clicking (`file://`) ignores my `config.json` edits
Chrome and Safari block `fetch('./config.json')` on local `file://` pages as a built-in browser security rule, so the page safely loads its inline defaults (`(630) 551-8737`, empty `webhookUrl`).
- **Fix:** Always test your live `config.json` changes and Google Sheets webhook on your **deployed HTTPS Netlify URL** (never via `file://`).

### Not receiving `[NEW BOOKING]` or `[CUSTOM SATELLITE QUOTE]` emails
1. Check the **Spam**, **Promotions**, and **Updates** tabs in `bgsnowoswego@gmail.com`, and mark the alert as **Not spam** so Gmail puts future leads straight in Primary.
2. Open `gas/Code.gs` and confirm `ALERT_EMAIL` at the top is `'bgsnowoswego@gmail.com'`.
3. Run `testDoPost` inside Apps Script and inspect the **Execution log** at the bottom for any error message. *(Note: consumer Gmail accounts allow up to 100 Apps Script emails per day — even if a massive blizzard ever exceeded that, every single booking still lands in your `Active Jobs` Google Sheet!)*

### Site stopped loading config or shows wrong phone/settings after editing `config.json`
99% of the time this is a tiny JSON typo:
- Make sure `null`, `true`, and `false` have **NO quotes** (`"manualSnowOverride": null`, NOT `"null"`).
- Make sure there is **NO trailing comma** after the last line inside `{ ... }`.
- Make sure you dragged the updated folder onto your **existing site's Deploys tab** in Netlify (rather than creating a brand-new site URL on `netlify.com/drop`).
