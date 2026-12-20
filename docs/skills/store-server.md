# A store in a server
When: store, shop, ecommerce, e-commerce, dropshipping, drop shipping, supplier, sourcing, catalogue, catalog, orders, fulfilment, fulfillment, velora, storefront, products
Summary: How to run an online store (dropshipping included) inside a Vexyline server: folders, the storefront and sourcing projects, workflows, goals and the rules that keep customers safe.
Parent: Building in Vexyline

## The idea
One server is the whole business. Its **Library** holds everything in folders; its **projects**
are the code (a storefront, a sourcing desk); its **hosted projects** run them at their own
address; **workflows** are the repeatable jobs; **goals** watch and act on their own. People and
assistants work in the same place, and every change is visible to the members.

## Folders (make them first)
```
Store/           the storefront: its project, its texts, its pictures
  Code/          the storefront project (hosted)
  Content/       product texts, pages, emails (documents)
  Media/         product photos, banners
Sourcing/        suppliers and products to sell
  Desk/          the sourcing desk project (hosted, staff only)
  Suppliers/     one document per supplier: contact, terms, shipping zones, MOQ, lead time
  Research/      product research, price comparisons, trends
Operations/
  Workflows/     the repeatable jobs (below)
  Reports/       daily and weekly reports the goals write
Archive/         anything replaced — move here instead of deleting
```
With MCP: `library_folder_create` for each, then `library_move` to file what exists.

## The projects
- **Storefront** (customers): catalogue, cart, checkout, order status. Prices, stock and shipping
  come from its own database or API — never typed into pages by hand.
- **Sourcing desk** (staff only): suppliers, volume prices, minimums and steps, shipping zones,
  one parcel per supplier, the margin per product. Sourcing fields never reach the storefront.
- Each is a Library project made of files, with a Dockerfile or a compose file, hosted with
  `hosting_add` and redeployed with `hosting_deploy` after changes. Check `hosting_status`, and
  `hosting_logs` when a deploy fails.
- **In a Cloud machine** (Vexyline Cloud) a project says in `vexyline.json` how it builds and starts:
  `"build"` (install and build — up to 25 minutes) then `"start"` (only starts, on `$PORT`). Its
  database runs in the machine: the start command calls `vexy-service postgres --port 5432 --user …
  --password "$DB_PASSWORD" --db …` and `vexy-service redis --port 6379` (127.0.0.1 only). Uploads and
  anything kept go under `$VEXY_DATA` — kept through deploys, removed by Delete. A machine for a Next.js
  shop needs about 3 GB of memory (its build).
- **Inside Vexyline**: `hosting_app` puts a hosted project in the server's Library as an App — the
  team opens the store or the desk inside Vexyline. `publish: true` also lists it in the host's app
  directory; an adult shop says `adults_only: true` (the server becomes 18+, and the directory shows it
  only to people who allow adult content).
- **A first catalogue** belongs in the store's own code, loaded once (a seed the person can read and
  change), with real supplier listings, costs kept admin-only, and shipping zones that do not lose money.
- **The store's chat**: `hosting_connect` connects one of your assistants (e.g. a support assistant made
  with `assistant_create`) to the store — its App-server key and the store's tools (search, details,
  cart, orders) — with the key and secrets written straight into the project's variables, shown to no
  one; its chats become rooms in a Support space. Then `hosting_deploy`.
- **Cleaning up**: `library_delete` and `hosting_delete` remove only what an agent of the same
  assistant made (and empty folders); the person deletes their own things in the app.
- **Before building anything new, look for what exists**: `workspace_list`, `hosting_list` — the
  business may already have its store and desk. Change those; never replace them.

## Rules that keep customers safe
- **Who a customer is comes from the store's own backend** (its session, its database) — never
  from what a model wrote or guessed. An assistant answering customers gets the customer from the
  app's tools (signed calls), and may only act on that customer's orders.
- **Secrets never go in files** (payment keys, supplier passwords, API tokens). A person sets them
  as the hosted project's variables in the app (Projects → Variables); code reads them from the
  environment.
- Prices shown to customers include what they pay (shipping and taxes said before checkout).
- Nothing is bought from a supplier, refunded or deleted without a person's OK: ask for an
  approval (goals) or leave it to a person.
- Sell one unit first: a supplier's minimum order and volume prices are what the shop BUYS (they
  belong in the margin), not what a shopper must buy.
- Supplier photos and texts belong to the supplier: rewrite descriptions, and use your own photos or
  ones the supplier allows.

## Workflows (Operations / Workflows)
Write each with `workflow_save` in the "Writing workflows" format — one command per step:
- **Sync supplier prices**: fetch each supplier's price list → compare with the catalogue → write
  a report of changes → (approved) update the prices.
- **Forward new orders**: read new paid orders → group them by supplier (one parcel each) → draft
  the supplier orders → wait for approval → send → save the tracking numbers.
- **Import a product**: a supplier's product page → title, photos, variants, cost → a draft
  product with the margin applied → a person publishes it.
- **Stock check**: suppliers' stock for the products on sale → hide what is out of stock.

## Goals (on their own)
- Every morning: new orders, late ones, and what needs a person → a short report in Reports.
- A watch on a supplier's price or stock page (checked without the model) → wake the assistant
  only when it changes.
- A mission for bigger work ("source three new products for the summer") with a plan and helpers.

## Building with an agent (Claude over MCP)
1. `server_overview` → see what exists; make the folders above if they are missing. The server's
   shape — spaces, rooms, roles, more assistants and their goals — is in "Arming a server"
   (`server_structure`, `space_create`, `room_create`, `assistant_create`, `goal_create`).
2. Read before changing: `workspace_files`, `workspace_read`, `workspace_search`.
3. Small exact edits with `workspace_edit`; new files together with `workspace_write_many`.
4. Deploy (`hosting_deploy`), then `hosting_status` / `hosting_logs` until it runs; `hosting_app`
   so the team opens it inside Vexyline.
5. Save the repeatable parts as workflows; tell the person what changed and where.
