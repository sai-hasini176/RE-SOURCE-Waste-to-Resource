# RE:SOURCE
Waste to Resource. Reimagined.

## Run on Windows
Put your `.env` in this folder, then double-click **CLICK HERE TO START.bat**. Close the two server windows to stop. To run it by hand instead:

Install Node 22 or newer. You need your `.env` file in the project's top folder (next to this README), pointing at your MongoDB. Starting fresh: copy `.env.example` to `.env` and set `JWT_SECRET`.

First terminal (API):

    cd server
    npm ci
    npm run dev

Second terminal (website), from the project's top folder:

    cd client
    npm ci
    npm run dev

Then open http://localhost:5173


Needs Node 22+ and MongoDB running locally (free Community Server). No paid services.

    cp .env.example .env        # then set JWT_SECRET
    (cd server && npm ci && npm run dev)
    (cd client && npm ci && npm run dev)   # second terminal; open http://localhost:5173

Tests (MongoDB running; they wipe the `w2r_test` database): `cd server && npm test`
Sample listings (local only, safe to repeat): `cd server && npm run seed`
Rule tests that need no database: `cd server && node --test test/rules.test.js`
First admin: register normally, then `cd server && npm run make-admin -- you@example.com`

## API
| Method and path | Access |
|---|---|
| POST /api/auth/register `{name,email,password,role}` | public, rate limited |
| POST /api/auth/login `{email,password}` | public, rate limited |
| POST /api/auth/logout (send `{}`) | signed in (ends all sessions) |
| GET /api/auth/me | signed in |
| POST /api/auth/forgot `{email}`; POST /api/auth/reset `{token,password}` | public, rate limited |
| POST /api/auth/verify/request (send `{}`); POST /api/auth/verify `{token}` | signed in; public |
| GET /api/admin/users; PATCH /api/admin/users/:id `{reason}` (empty restores) | admin |
| POST /api/listings/:id/reports `{reason: hazardous\|misleading\|scam\|personal_info\|other, details?}` | signed in, not the owner; one open report per listing |
| GET /api/admin/audit | admin; newest 200 security actions |
| GET /api/admin/reports; PATCH /api/admin/reports/:id `{status: "dismissed"}` | admin |
| GET /api/admin/listings; PATCH /api/admin/listings/:id `{reason}` (empty restores) | admin |
| GET /api/categories | public |
| GET /api/listings `?q,category,condition,city,free=1,maxPrice,industrial=1,supply,sort=newest\|price_asc\|price_desc,page,limit` | public; available and reserved only |
| GET /api/listings/:id, GET /api/images/:id | public (sold listings stay reachable by link) |
| GET /api/matches `?category` (required), `keyword,quantity,unit,budget,condition,city,state,handover` | public; top 20 with reasons |
| POST /api/identify `{title?,description?,image?}` (image is base64 JPEG/PNG/WebP) | supplier, industrial; 20 per 15 min |
| POST /api/listings/:id/enquiries `{message}` | signed in, not the owner; one live enquiry per listing |
| GET /api/enquiries | own enquiries, as buyer or supplier |
| POST /api/enquiries/:id/messages `{message}` | the two participants |
| PATCH /api/enquiries/:id `{status: accepted\|declined\|closed}` | supplier accepts or declines; either closes |
| GET, POST /api/needs; DELETE /api/needs/:id | own saved needs (same fields as matching; max 10) |
| GET /api/demand | supplier, industrial: anonymous saved needs matching own listings |
| GET /api/my/listings | signed in |
| POST /api/listings | supplier, industrial (100 listings each) |
| PUT, DELETE /api/listings/:id | owner |
| POST /api/listings/:id/images (raw JPEG/PNG/WebP, max 2 MB, max 5 per listing) | owner |
| DELETE /api/listings/:id/images/:imageId | owner |

Listing body: `title, description, category, quantity, unit, price, condition, status, city, state, pickup, delivery`, plus optional `supply` (once, weekly, monthly), `bulk` and `specs` (500 characters). `industrial=1` lists bulk or recurring supply. For recurring supply, quantity and price are per delivery. Price is in rupees for the whole lot.
Photos are stored in MongoDB. Hazard screening is a keyword list (server/src/rules.js), not a safety guarantee.

## Limits
After 10 sign-in attempts without success in 15 minutes an account is locked until the window ends or the password is reset. Each IP may make 1000 API requests per 15 minutes. Behind a reverse proxy, set `TRUST_PROXY` to the number of proxies.

## Email
No email provider is connected. With `MAIL_PROVIDER=console` (default) reset and confirmation links are printed in the server console. In production, or with `MAIL_PROVIDER=none`, nothing is sent and password reset answers 503. To send real mail, add a `{ enabled, send({to, subject, text}) }` object in server/src/mailer.js. Unconfirmed accounts are not restricted.

## Material suggestions
By default (`AI_PROVIDER=demo`) suggestions come from keyword rules. They are labelled as not AI, ignore photos and state no confidence.
For AI, set `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` and `AI_MODEL` (a model that accepts images). This is a paid service and receives the seller's title, description and photo (metadata removed). It has not been run against the live service. To add another provider, implement `{ ai, readsPhotos, identify() }` in server/src/identify.js.

## Matching
Category is required. Each other criterion counts only if entered; weights are in server/src/matching.js. Availability always counts. Units that can't be compared are skipped, so read the reasons beside the score. Location compares city and state names, not distance. The newest 500 open listings in the category are scored.

Original code; no source copied from the audited repositories (docs/REPOSITORY_AUDIT.md).
No licence has been chosen yet; that is the owner's decision.
