# Proxies

Settings → **Proxies** routes the app's internet requests through relays you run, so the services you use see the relay's address instead of yours.

## What a proxy is here

A proxy in Vexyline is a relay: a small web service that forwards each request to its destination and passes the answer back. A ready-made one runs on Cloudflare Workers for free (the file docs/privacy-relay-worker.js in the app's source, with setup steps at the top). Ordinary HTTP or SOCKS proxies can't be used by the app directly.

## Add proxies

1. Open **Settings** → **Proxies**.
2. Tap **Add a proxy**. Enter a name, the relay's https address, how it takes the target (**Target in header** for the Cloudflare relay) and its token.
3. Tap **⚡** to test it. It shows the address the internet sees through the relay, next to your direct address.
4. Turn on **Route traffic through proxies**.

## The pool

Add several proxies for reliability. They are tried in order (move one up with the arrow). If a proxy is down, it is skipped for a minute and the next one carries the request. Errors from the services themselves, like a rejected API key, are shown as usual and don't count against the proxy.

**Connect directly if every proxy fails** is off by default: if every proxy is down, requests stop instead of revealing your address. **Don't proxy the local network** keeps servers on your Wi-Fi, like Ollama, direct.

## What goes through proxies

Model providers (including streamed replies), web search, Wikipedia and reading web pages. Not covered: downloading on-device models and live rooms, which use the phone's own networking.

## Trust

A relay sees which services you use, and can see what you send to them. Use relays you run yourself or trust.
