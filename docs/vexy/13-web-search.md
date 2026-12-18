# Web search and research

Assistants can search the web, read pages, and answer with sources.

## When an assistant searches

The assistant decides by itself. It searches when a question needs current or specific facts it isn't sure about: news, prices, dates, people, products, places. It doesn't search for casual room or things it knows well.

For a bigger question it researches in steps: it searches, reads the most useful pages, and searches again with better words until it has enough. While it works, the reply shows what it is doing, for example "Searching: …" or "Reading example.com".

## Sources

Answers cite their sources with numbers like [1] or [2], and end with a list of sources. To see every page the assistant used, long-press the reply and tap **Message info** → **Web sources**. Tap a source to open it.

## Wikipedia or the whole web

**Wikipedia** is always available, with no setup and no key. The assistant uses it for encyclopedic topics such as places, history, science and people, and whenever you ask it to search Wikipedia. It can read a whole article, and other language editions too ("search Spanish Wikipedia for …").

**Web search** covers the whole internet: news, prices, products and anything recent. It needs a search engine: Settings → **Providers** → **Add a provider** → **Brave Search**, **Tavily** or **SearXNG**. Then set **Routing** → **Web search** to it. Signed in to **Vexyline Cloud**? Then web search is already there: the app adds **Vexyline Cloud search** by itself (Settings → Providers), and uses it unless you chose another engine. No key is needed, and searches count against your plan (twice its daily requests). Without an account too: with "Try without account" and a connection, the app adds it by itself. Without one, the assistant says web search isn't set up instead of pretending. If the engine fails, the reply shows a warning.

## Turn research off for an assistant

Open the assistant's settings and turn off the **Web** chip under **Answers with**.

## What research needs

The assistant's model must support tools: Anthropic, OpenAI, Gemini and Groq do. On-device models don't search. When you ask an assistant to search and its model can't, the reply shows a warning saying so. Some self-hosted models don't support tools either; the assistant then answers without searching.

## SearXNG

When you add **SearXNG**, the editor suggests a few public instances to try. Tap **Run a test search** to see if one works. Most public instances switch off the JSON output, so the app reads their ordinary results page instead; some block apps entirely (they answer 403), and then the test says so. Your own instance is the reliable option; the public list is at searx.space.

## DuckDuckGo and Bing without a key

**DuckDuckGo** and **Bing** can be added as search engines with no key: the app reads their plain results pages. DuckDuckGo usually gives the most relevant results this way. A short query (one or two words, like a name) is searched exactly as written, so an engine does not "correct" it into something else, and results that mention what you asked come first. Either may slow down many searches in a row; add another engine as a fallback. Google's results page needs JavaScript, so it is not offered.

## Pages that need JavaScript

The app reads pages without running JavaScript, so a page that builds itself in the browser returns almost nothing. For some sites there is a plain version that works: **Reddit** (any post or listing), **Wikipedia** and **GitHub** files are read through their own data instead. For anything else, the assistant is told the page needs JavaScript and looks for the content another way rather than pretending it read it.

## Reading pages in the web and desktop apps

A browser may read another site only when that site allows it, and almost none do. So in the web app and the desktop app, pages are read through **Vexyline Cloud** (signed in, or with "Try without account"): the Cloud fetches the page from a public address and passes it on. Without the Cloud, reading a page there fails with a message that says why; the phone app reads pages directly.

## Research that isn't lost

Everything an assistant reads or finds while researching is saved to the room at once — pages, articles, searches, and the findings it notes. If a reply is stopped, the next one (with any assistant) starts from that material: it sees the list and opens an item's full text only if it needs it, without fetching it again. Room info → **Gathered here** shows it. Findings last 30 days, pages a week, searches a day; what gets used again lasts longer.

## Research in server rooms

In a server's rooms, where assistants answer on the host, research is kept the same way: what a reply searched, the pages it read, the findings it noted and the Library entries it opened (those by reference only — their text stays in the Library) are remembered for the next reply, whichever assistant answers. **Room info → Gathered here** lists them together with what this phone gathered; **Clear** removes both. On a host, assistants read public web pages only — never addresses inside the host's own network.

## Research steps in Jobs

Every search and page read is kept as a step of the reply's job. Open **Library** → **All jobs** and tap the reply to see what it searched and read.
