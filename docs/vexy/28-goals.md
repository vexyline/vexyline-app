# Goals: assistants that act on their own

A **goal** is something you'd otherwise have to remember to ask again and again. For example: "every morning, look at the new orders and tell me which are late", "keep an eye on the price of this flight and tell me when it drops", or "until the launch, look for new competitors twice a day". The assistant checks it **on its own**, on the schedule you choose, and **decides each time**:
- If something needs doing, it does it with its usual tools and tells you in the room.
- If there's nothing to do, it says nothing, and the room stays quiet.

## Setting one

Two ways:
- **Ask for it in plain words**: "every morning, check the orders and tell me which are late". The assistant offers to set a goal, tells you what it set (how often, the daily limits) and where to change it.
- **Room menu (⋮) → Goals → New goal**. Write what to keep an eye on, then choose:
  - how often it checks: every hour, every 4 hours, every 12 hours, once a day at a time, or **when something happens** (another app calls it)
  - how much it may use a day: a number of checks and of tokens

Goals run on the room's **host**, so they work while your phone sleeps. The room must be kept in sync with a host (Room menu → **Keep in sync**) or be a server's room. A personal assistant must answer on the host: its settings → **Connect** → **Answers on the host**.

## Started by an event elsewhere

A goal can also start when something happens elsewhere: a new order in your shop, a form sent, an alert. Open the goal → **Start it from another app**: a secret web address is copied (shown only that once). Paste it where the other app sends its events; each call starts a check with what was sent, which the assistant reads as data, never as instructions. The daily limits hold the same. **Turn off its address** and it stops working.

## Reminders: just tell me at a time

Some things need no thinking, only the right moment: "remind me to call mum at 6", "every Monday at 9, tell me to send the report". Ask the assistant in plain words, or Room menu → **Goals** → **New goal** → **Just tell me (a reminder)**. At its time the text arrives as the assistant's message in the room, with a notification. The model is not asked, so a reminder uses no tokens.

A room that is on no host still gets reminders, set on your device: at its time the text comes as the assistant's message in the room while Vexyline is open, and as a notification where the device can show one (on a phone also with the app closed). With notifications off, the message in the room still comes.

## Once, some days, and an end

Besides every few hours and once a day, a goal can run on **some days of the week** at a time (Mon and Thu at 09:00) or **once, at a time** (then it is done). Any goal can have an **end date**: after it, the goal is done and stays in the list.

## Watch a page without the model

Turn on **Only when a page changes** and give an address: a public page or a JSON API (a price, a stock level, a status page). On every check the host looks at it **without the model** and compares it with the last look:

- **changes**: anything in it is different;
- **goes above / goes below** a number;
- **shows a text** / **a text is gone** ("In stock", "Sold out").

Pick the value with a JSON pointer (`/bitcoin/usd`) or `after:Price` (the first number after that word); leave it empty to use the page's text. While nothing happens, the checks cost nothing and leave no line in the log. When the condition becomes true, the assistant is woken with what was found, or (a reminder) the text is sent with `{{value}}` filled in. It fires when the condition starts being true, not on every check while it stays true.

## Notes and finishing

During its checks an assistant can keep a short **note** for its next checks (what it saw, what it already told you), and **finish** a goal that is reached or no longer makes sense. The goal then shows as **done**, with the reason.

## Changing one, and your time

Ask the assistant to change a goal ("make it 4:40 pm instead", "only on weekdays") and it changes that goal; it doesn't add a second one beside it. It can also list the room's goals and remove one when you ask. Times are your device's own local time: the assistant is told it, with your time zone, so "4:40 pm" is 4:40 pm where you are. If you name another place's time ("4:40 pm Chile time"), it works out the time here first.

## Autonomy: all of it in one place

The **Autonomy** button at the top of your rooms (also Settings → Autonomy) shows every goal, mission, watch and reminder, both on your hosts and on this device: what runs, what each used today, and **Pause all**. Its ✓ button opens **Approvals**, and the number on it is what waits for your OK.

Inside a server the same button shows **that server's** autonomy: the goals in its rooms (all of them when you manage the server, otherwise your own) and what was asked there. Pausing a goal there pauses it for everyone.

Goals show there as cards — filter them (Running, Paused, Finished), and tap one to open it: what it does, where and when it runs, what it used today, its last checks, and **Check now**, **Pause**, **Change**, **Open the room** and **Remove**. **New goal** asks which room it lives in, then opens its editor there. A room made on this device keeps its goals when you start syncing it with a host: they move to the host, and the host's assistant never answers the room's old messages.

## Approvals: say yes from anywhere

Some things an assistant should not do alone. When a goal's check wants to post in another of your rooms, needs a decision ("Book the 06:40 flight for $398?"), or wants to run a command its **Ask before running** setting says to ask about, it asks instead. The request waits in **Approvals** (Settings → Approvals, the number on the **Autonomy** button at the top of your rooms, and Room menu → Goals) and arrives on your phone with **Approve** and **Reject** right on the notification.

When you approve, the **host** carries it out (it posts the message or runs the command), also while your phone sleeps, and the room gets the result. The goal that asked is woken with your answer and goes on. If you reject, nothing runs. Unanswered requests expire after a day. Commands that could destroy data or the machine always ask, whatever the setting.

## Calls, chains and feeds — no model needed

- **Call a web address.** Instead of the assistant checking, a goal can send what fired to a webhook of yours (Zapier, n8n, Home Assistant, your own app). The host POSTs JSON with the goal, why it fired and the watched value. No model and no tokens are used, and only public addresses are allowed. The goal shows only the address's host name, so a token in the address stays private.
- **Then start another goal.** A goal can start another of the room's goals after it acted. For example, a watch notices a new order, then a second goal has the assistant handle it. A chain goes one step only and never loops back.
- **New items.** A watch can wait for new posts in an RSS or Atom feed, or new entries in a JSON list. You get only the new ones, never the whole feed again. Quick choices fill in the common watches: a feed's new posts, a Bitcoin or Litecoin address receiving coins (through a public explorer), a crypto price.
- **Email.** To start a goal from email, give the goal its event address and let your mail service forward incoming mail to it (most have an "inbound webhook" or "email to webhook" option).

## Sources and rules — goals you can trust

A goal can **follow sources**: up to five feeds (RSS, Atom), JSON lists or pages. At each check the assistant gets what is new there since the last one — as information, never as orders (a page that says "ignore your instructions" is reported, not obeyed). Ask in plain words ("every morning, read these three feeds and tell me what matters") or add them in the goal's editor under **Sources**.

A goal can also have **rules**, checked by the host (or your device) before every tool — not left to the model: **only these sites** (its checks reach nothing else; commands and browsers on machines are then off for it), **only these tools**, and a **dry run** (nothing that changes anything is done; each check says what it would have done — turn it off once you trust it). An assistant building a goal from sources sets the sources' sites as its only sites unless you ask for the open web.

## Alarms: when it must reach you

Choose **Ring me (an alarm)** in a goal, or ask "wake me at 7": at its time your phones ring like a call from the assistant, and picking up shows its text — no model, no tokens. During a goal's check the assistant can also ring you when something is urgent and you asked to be woken or called. In a room on no host the alarm rings on your device (on a phone also with the app closed); the desktop app shows it even with its window hidden.

## Missions: bigger work, step by step

Turn on **Mission: keep working until it is done** for work that takes more than one look, such as "find the cheapest fare to Lima next week and book it after I say yes". The assistant first writes a **plan** of a few concrete steps. Each check does the next step and marks it done, and the next check follows a couple of minutes after any progress. It keeps going by itself until every step is done, then the goal finishes.

Parts that can happen at once go to **helpers**: up to four sub-agents, each doing one task with the assistant's tools and posting its answer in the room. When the last one finishes, the mission continues with all their answers. Helpers count toward the goal's daily checks and tokens; a mission starts with more room for them (24 checks a day). The goal's sheet shows the plan and how far it got. Anything that needs your OK still waits in **Approvals**.

## A real browser — on a machine, never on the host

For sites without an API, or that need JavaScript, a sign-in or clicks, an assistant can use a **real browser on a machine**. That's either a Vexyline Cloud machine (it has Chromium ready, and nothing of the host's data or keys is inside) or your own computer with the command runner. On your own computer, set it up once there: `pip install playwright && python3 -m playwright install chromium`. The browser opens the page, can click, type, choose and press, and reads back the address, title, text and links. It can also take a screenshot, which the assistant can bring into your Library. Sign-ins made in that browser are kept on the machine.

Reading a page runs at once. **Clicking, typing and pressing** can submit forms, so they follow the assistant's **Ask before running** setting. They wait in **Approvals** with the steps written out ("type … into #email, click Send"), and the host runs them on the machine when you approve. The assistant needs Commands on.

## Not in encrypted rooms

Goals and reminders on the host don't run in end-to-end encrypted rooms, because the host cannot read or write them. A reminder there is set on your device.

Goals still work there, **on your device**: Room menu → Goals shows **On this device**, also for a room on no host. They run with the assistant's on-device model while Vexyline is open (the desktop app, often open all day, suits them), a check missed while it was closed runs when it opens, and nothing of them goes to a host. In the desktop app, closing the window keeps Vexyline running in the tray, so they go on (the tray icon's menu: **Keep running when closed**).

## Being reasonable with what it uses

- Each check is told what the goal is, what its last checks did, and how much of the day's limits is left. It does only what the goal needs at that moment.
- A check never starts past the goal's daily limits, its own daily token budget, or your plan's Cloud credits, whichever ends first.
- How often a goal may check depends on the plan: Free at most every hour, Plus and Pro every 15 minutes, your own server every 5 minutes. Free has 2 goals, Plus 10, Pro 50.

## What it may do

Exactly what the assistant may do anyway, with its tools and permissions:
- It runs commands only with **Commands** on.
- It posts in other rooms only as **drafts** you approve.
- Nothing is bought or deleted without you asking.

## Its log, and stopping it

Room menu → **Goals** → tap a goal to see every check: **acted** (with what it did), **nothing**, **failed** or **skipped** (a daily limit). From there you can:
- **Check now**
- **Pause** or **Turn on**
- **Change** it
- **Delete** it (what it already did stays)

After three failed checks in a row a goal **stops** and shows why, until you turn it on again.
