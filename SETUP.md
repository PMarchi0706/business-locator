# Google API Key Setup Guide

Welcome! This guide will walk you through getting a Google API key for the Business Locator tool. Don't worry—you won't be charged unless you set it up that way. Follow each step carefully.

## ❓ Will This Cost Me Money?

**Short answer: No, not unless you exceed the free allowance.**

- Google Cloud provides a **free monthly allowance** for new projects (the exact amount changes—check their pricing page to confirm).
- This guide shows you how to **set a quota cap** so the tool stops making API calls once you hit your limit. Usage stops instead of unexpected charges appearing.
- Adding a payment method is required as an anti-abuse gate. Google says it plainly: it does not mean you will be charged.
- We also show you how to set a **$0 budget alert** so you're notified the instant anything unexpected happens.

---

## Step 1: Create a Google Cloud Project

1. Go to [console.cloud.google.com](https://console.cloud.google.com).
2. Sign in with your Google account (create one if you don't have one).
3. Near the top left, next to the Google Cloud logo, click the **Project** dropdown.
4. Click **New Project**.
5. Enter a project name (e.g., "Business Locator").
6. Click **Create**.
7. Wait for the project to be created (this takes 30 seconds to a minute). You'll see a notification when it's ready.

---

## Step 2: Enable Billing

Billing must be enabled to use the Google Maps APIs. This is how Google prevents abuse, not how they charge you.

1. On the left sidebar, click **Billing**.
2. If prompted to create a billing account, click **Create billing account**.
3. Enter your name and address.
4. Add a payment method (credit or debit card).
5. Check the terms of service and click **Start free trial** or **Agree and continue**.
6. You're done—no charges yet. Google will only charge you if you exceed the free allowance.

---

## Step 3: Enable the Required APIs

The Business Locator tool needs three APIs: **Places API (New)**, **Maps JavaScript API**, and **Geocoding API**.

1. On the left sidebar, click **APIs & Services** > **Library**.
2. Search for **"Places API"** in the search bar.
3. Find **"Places API (New)"** in the results (not the old "Places API").
4. Click on it and click the blue **Enable** button.
5. Wait for it to enable (you'll see "API enabled" in a few seconds).
6. Click the back button or go back to **APIs & Services** > **Library**.
7. Search for **"Maps JavaScript API"**.
8. Click on it and click the blue **Enable** button.
9. Wait for it to enable.
10. Click the back button or go back to **APIs & Services** > **Library** one more time.
11. Search for **"Geocoding API"**. This one powers the "search radius" feature — it turns the location you type into a map point so results can be limited to a radius.
12. Click on it and click the blue **Enable** button.
13. Wait for it to enable.

All three APIs are now enabled.

---

## Step 4: Create an API Key

1. On the left sidebar, click **APIs & Services** > **Credentials**.
2. Click **Create Credentials** (blue button at the top).
3. Choose **API Key** from the dropdown.
4. A popup will show your new API key. **Copy it** and save it somewhere safe (you'll paste it into the tool soon).
5. Click **Close**.

You now have an API key. Keep it private—don't share it in emails or on the internet.

---

## Step 5: Restrict Your API Key

Restricting your key protects it from misuse. You'll limit it to work only on your localhost address and only for the three APIs you just enabled.

### Restrict to Your Website

1. On the **Credentials** page, find your API key in the list and click on it to open its details.
2. Under **Application restrictions**, select **Websites** (if not already selected).
3. Click **Add an HTTP referrer**.
4. Enter `http://localhost:3000/*` and click **Add**.
5. Click **Add an HTTP referrer** again.
6. Enter `http://localhost/*` and click **Add**.

### Restrict to Your APIs

1. Scroll down to **API restrictions**.
2. Select **Restrict key** (if not already selected).
3. Check **Places API (New)**.
4. Check **Maps JavaScript API**.
5. Check **Geocoding API**.
6. Uncheck any other APIs.
7. Click **Save** at the bottom.

Your key is now restricted and safe.

---

## Step 6: Set a Quota Cap

A quota cap stops the tool from making API calls once you hit a daily limit. This is your strongest protection against surprise bills.

1. On the left sidebar, click **APIs & Services** > **Quotas**.
2. In the **Services** filter on the left, search for and click **Places API (New)**.
3. Find the row for **"Requests per day"** (you may need to scroll).
4. Click on this row to open its details.
5. Click the pencil icon to edit the quota.
6. Set a daily limit (e.g., **1000 requests per day**). For typical prospecting use, this is plenty.
7. Click **Update quota**.

Once you hit 1000 requests in a day, the API will stop responding until the next day. No charges.

---

## Step 7: Set a Budget Alert

A budget alert emails you if anything unexpected happens. We'll set it to alert you at $0.01 so you're notified instantly if any unusual activity occurs.

1. On the left sidebar, click **Billing**.
2. Click **Budgets & alerts**.
3. Click **Create budget**.
4. Under **Budget name**, enter "Alert on any spending" (or any name you like).
5. Under **Budget amount**, enter **0.01** (this creates a $0.01 alert—the smallest amount).
6. Click **Next**.
7. Under **Alert threshold**, enter **100%** (alert when spending reaches 100% of the budget).
8. Under **Email recipients**, enter your email address.
9. Click **Finish**.

You're done. If anything unusual happens, you'll get an email immediately.

---

## Step 8: Add Your API Key to the Business Locator Tool

1. Open the Business Locator tool in your browser.
2. You'll see a prompt or settings area asking for your API key.
3. Paste your API key (the one you copied in Step 4).
4. Click **Save** or **Confirm**.
5. The tool is now ready to use. Your key is stored only in your browser's local storage—never uploaded to a server.

---

## Step 9: Important: Confirm Current Pricing

Google changes free-tier limits and pricing periodically. The amounts and limits mentioned in this guide may have changed. **Before relying on the tool heavily:**

1. Visit [Google Cloud's pricing page](https://cloud.google.com/maps-platform/pricing) and check the current pricing for Places API, Maps JavaScript API, and Geocoding API.
2. Check the current **free monthly allowance**.
3. Compare it to your expected usage.

Don't worry—the quota cap you set in Step 6 protects you regardless. Google will not charge you beyond what the cap allows.

---

## Troubleshooting

### "The API key is invalid" or the tool doesn't work:
- Double-check that you **enabled all three APIs** (Places API (New), Maps JavaScript API, AND Geocoding API).
- Make sure you **enabled billing** on your project.
- Wait 5–10 minutes—sometimes it takes a moment for APIs to activate.
- Refresh your browser.

### "I want to change my API key later":
1. Generate a new key following Steps 4–5 above.
2. Open the Business Locator tool.
3. Clear your saved key (there's usually a **Clear** or **Remove** button in settings).
4. Paste your new key and save.

### "I got a quota alert or billing notification":
- Check your quota cap (Step 6) and budget alert (Step 7) settings. You may have hit a limit.
- Review your API usage in **APIs & Services** > **Quotas** to see how many requests you've made.

---

## Questions?

If you're stuck, check [Google Cloud's official documentation](https://cloud.google.com/docs) or contact Google Cloud support. You're protected—the quota cap and budget alert mean you won't face surprise charges.

Good luck! 🚀
