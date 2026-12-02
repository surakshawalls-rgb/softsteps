# Soft Steps visitor analytics setup

## What it records

After a visitor selects **Allow analytics**, the site records each public page view with a random first-party visitor ID, page path, referring website host, browser type, device type and timestamp. The ID cookie expires after 180 days. Admin routes are excluded. The tracker does not collect names, email addresses, phone numbers, precise location or raw IP addresses.

The choice is saved in local browser storage. Visitors who select **Reject analytics** are not tracked. Name, email and phone details should continue to be collected only through a clearly labeled enquiry form, where the visitor submits them. The existing custom-requirement form already captures contact details for submitted enquiries; those details are not silently attached to analytics visits.

## Database setup

1. Open the Supabase project used by the website.
2. Open **SQL Editor** and create a new query.
3. Paste and run `supabase/visitor-tracking-setup.sql`.
4. Deploy the updated Angular site.
5. Open the public site in a private/incognito window, choose **Allow analytics**, visit a few public pages, and then check **Admin > Visitor Analytics**.

The SQL grants anonymous users permission to insert only constrained analytics events. Only authenticated accounts listed in `admin_users` can read the event list or summary. Admin dashboard visits are not added to the analytics count.

The counter includes consented page views. “Unique browsers” is an estimate based on the random cookie, not a count of verified people. Automated traffic can also affect public page-view counts.
