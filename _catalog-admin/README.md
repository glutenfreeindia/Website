# Catalog administration

The storefront stays on GitHub Pages. Its public /admin/ page links to a single-instance HTTPS service. The service uses a GitHub App user token so every commit requires both app and user permissions. Tokens and PKCE verifiers stay in process memory. Restarting or scaling down the service ends sessions. Session cookies expire after 30 minutes. The inventory manager has no connection to this service.

## First deployment

1. Create a private GitHub App under the website repository owner's account or organization. Use https://admin.glutenfreeindia.com as the homepage and https://admin.glutenfreeindia.com/callback as the authorization callback. Enable expiring user tokens, disable webhooks, and grant repository Contents read and write. Leave other permissions at their defaults. Install it only on glutenfreeindia/Website.
2. In Render, create a Blueprint from the implementation branch of this repository. Enter GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET directly in Render. Set EDITOR_IDS to a comma-separated list of approved numeric GitHub user IDs. Confirm the account identity before adding an ID. Never paste a client secret into chat, Git, or a Pages file.
3. In the existing DNS zone, point only the admin subdomain to the target shown by Render. Wait for domain verification and TLS issuance. Leave the storefront DNS in place. Use the custom hostname for sign-in.
4. Verify that an anonymous visit to /api/products returns 401, an approved account sees the catalog, and sign-out removes access. Use a separate staging repository for write tests. Production saves commit directly to main and trigger the existing Pages publishing process. GitHub branch protection still applies.
5. Publish the Pages /admin/ entry after the service and domain are verified. To revoke an editor, remove their ID and restart the service. Uninstalling the GitHub App removes its repository access.

Only the public storefront catalog and newly encoded product images belong in this repository. Uploading an image commits it immediately. Unreferenced uploads can remain in Git history. Keep supplier costs, stock levels, orders, credentials, and any future private inventory data in a separately authorized backend.
