# Wallet

The **Wallet** tab holds your Solana, Ethereum, BNB Smart Chain, Monero and Wownero wallets, and tokens such as USDC and USDT. They all come from 12 words — at first your recovery phrase, the same words that keep your encrypted rooms. You don't need another account or password. Only you hold the keys: Vexyline never sees them, and cannot move or bring back what is in your wallets.

```figure:cards
key | One set of 12 words | The words you got when you set up encryption open your wallets too. They stay in this phone's keychain.
shield | Your keys, not ours | Every key is made on the phone from the words, when it is needed. Nothing about them goes to a server.
phone | The same funds elsewhere | Type the words into Phantom, MetaMask or Cake Wallet (Monero, as BIP39) and the same funds appear.
```

## Open your wallets

- **An app-lock PIN first**: the wallets open only with one (Settings → Privacy → **App lock**). Without it the Wallet tab shows **Set a PIN**; removing the PIN closes the wallets until one is set again.
- **Set up encryption here** (Settings → Privacy and security → Encryption): your wallets are ready at once.
- **Already have your words**: Wallet → **Use my 12 words**, then type them.
- **New words just for wallets**: Settings → Privacy and security → Encryption → **Key sets** → **New key set**.

The wallet opens at once: it draws from the addresses kept on the phone and fills in the balances as they arrive.

## Coins and tokens

The bar under the title works like the Library's folders. Tap a coin to open it; tap **+** to add more:

- **Bitcoin and Litecoin**: there from the start, each with one native SegWit address (bc1q…, ltc1q…).
- **Ethereum**: there from the start too, right after Bitcoin. **BNB Smart Chain** is added with **+**; the two share one address (the one MetaMask shows for your words).
- **Tokens**: USDC and USDT on Solana, Ethereum and BNB Smart Chain, from the addresses their issuers publish.
- **Your own token**: pick the network and paste the token's address. Its decimals are read from the network. Anyone can make a token with any name, so add only addresses from the token's own makers.

The **search** icon in the header finds a coin or token by name, symbol or network, including ones you can still add. **…** → **Hide** removes an added coin from the bar; its funds stay where they are.

## Your holdings

**Your holdings** shows what you hold in dollars and the change over 24 hours (prices from CoinGecko — only the coin's name is sent, never your address). Tap it to open the chart of the price over **1D**, **1W**, **1M** or **1Y**; touch the line to see the date, time and value at that point. Wownero's price comes from Neroswap (the volume-weighted price of the markets it counts).

## Receive

Tap **Receive**. It shows a QR code with the Vexyline mark and the address, with **Copy** and **Share**. Send only that coin, on that network, to that address. A token arrives at its network's address (USDC on Solana at your Solana address).

For Monero and Wownero, **New address** gives a fresh address (a subaddress) any time, and **For a room** gives a room its own one, picked from your rooms with a search. Payments into different rooms then cannot be linked to each other. A room keeps its address. Addresses are numbered in order, so any wallet that restores your words finds them.

## Send

On Solana, Ethereum and BNB Smart Chain, for coins and tokens: **Send** → paste or scan the address → amount (**Max** leaves the network fee) → **Review** → **Send now** → confirm it is you. A payment you send cannot be taken back.

- **Network fee**: Slow, Normal or Fast, each priced in the network's coin before you send. Fast pays at most 35 % over the network's price on Ethereum and BNB; on Solana the extra is capped at 0.0005 SOL.
- A token needs a little of its network's coin for the fee (SOL, ETH or BNB) — the fee is always paid in that coin, never in the token. If it is missing, the message says so in full.
- Pasting this wallet's own address says so.
- On Solana, if the receiver never held that token, an account for it is made — about 0.002 SOL, once.
- A payment request (a QR code from a shop, or Vexyline's own checkout) fills in the address, the amount and the token, and its reference goes with the payment so the shop finds it.

## Monero and Wownero

Your phone (or browser) finds your Monero and Wownero itself: it reads the chain with your view key — from the moment the key set was made here (nothing can have arrived before), or 2 days before for key sets from earlier versions or typed in (older payments: **Scan from**) — and shows **Scanning the chain… %** under the balance until it is **Up to date · block …**. While the Wallet is open it looks for new blocks every 20 seconds, and the balance and Activity update on their own. If a scan stops, the line says why — tap it to try again. You do not need a node of your own: your host uses public nodes, and reads blocks a couple of hundred at a time. A payment to you shows as soon as it is in the mempool (**in the mempool**, counted as arriving), then **confirming (1/10)** and so on. A new **Scan from** takes over at once — the scan that was running stops. While it scans, the line shows the blocks left and, once it knows its speed, about how long — and under it where the scan started and what the last step took. If the node is slow, the line counts the seconds it has waited, says what your host is doing (asking the node, downloading — how many MB — or checking the blocks) and why the last try failed. If a scan seems stuck, **… → Scan from → Test the connection** shows how each node your host uses answers, asks each node its height on new connections (servers behind one address that are out of step show as "heights differ" — the usual reason a scan slows down near the top), tries the real scan path near the top, times this device's own scan — and **Copy the report** puts it all on the clipboard to send on. **Check a payment** (on that page): paste a payment's transaction ID — your device works out with your view key whether it is yours, how much, and in which block, and **Scan from that block** finds it. If it says it is not to this wallet, it went to an address of a different key set, or to a different wallet. Nothing about your keys leaves the device: the blocks come from your Vexyline host (every block, so it learns nothing about you) or from your own node.

- **Balance**: everything that arrived. What arrived in the last few blocks (10 on Monero, 4 on Wownero — about 20 minutes either way) is shown as arriving: it can be spent after that.
- **Send**: the same steps as other coins. The payment is built and signed on your device when you tap **Review** (the button says what it is doing: reading the chain, asking the fee, choosing the outputs it mixes with), so the fee you see is exact; it goes out only after you confirm. If a step fails, the red line says which one and why. **Max** sends everything spendable, less the exact fee.
- **… → Scan from a block or a date**: for a wallet that received money before it was set up here — the last month, 6 months, a year, a day you type, or a block number (a "restore height" from another wallet). The page shows the chain's height now. Further back takes longer (a year is about 260,000 Monero blocks, 105,000 Wownero blocks).
- In a browser, they need your Vexyline host connected (their nodes refuse web pages). Browsers have no pull-down: use the refresh button at the top.

Wownero follows its own rules — rings of 22, five-minute blocks, its own block header and address prefixes — and Vexyline's engine for it is the Monero one adapted to exactly those rules.

## Bitcoin and Litecoin

Native SegWit addresses (bc1q…, ltc1q…) — the same ones BlueWallet, Sparrow and Electrum (Bitcoin), and Electrum-LTC, Trust and Exodus (Litecoin) show for your 12 words. Each coin uses one address; the change of a payment comes back to it.

- **Balance and activity**: read from mempool.space (Bitcoin, then blockstream.info) and litecoinspace.org. What is not in a block yet shows as pending. If the app cannot reach them, your Vexyline host asks for it.
- **Send**: the payment is built and signed on your device when you tap **Review**, at each speed (Slow, Normal, Fast from the network's current fee rates), so the fee you see is exact. **Max** sends everything, less the fee. Only the signed payment leaves the device.
- **Account key (xpub)**: on Bitcoin or Litecoin, **⋯ → Address and keys** shows the address and the account key (m/84'/0'/0' for Bitcoin, m/84'/2'/0' for Litecoin) as a **zpub** (Sparrow, BlueWallet, Electrum, Electrum-LTC), an **xpub** (the same key, for services that ask for one) and a **descriptor** (Bitcoin Core, Litecoin Core). It cannot move funds, but whoever has it sees every payment of the account.
- **The whole account**: the wallet finds every address of the account that was used — the way other wallets do, up to 20 unused in a row — so payments to other addresses of it are in the balance and the activity, and can be sent. That is how the account key can take payments elsewhere: paste it into Vexyline's checkout (`PAY_BTC_XPUB` / `PAY_LTC_XPUB`) or a payment service, and what they receive shows up here. The checkout never uses the first address (the one this wallet shows), and a payment from before an invoice is never counted for it.

## Activity

Each coin and token has its activity: received, sent, failed, with the amount and time. Tap a line to open it — the transaction ID, the other side and the network fee, each copyable — and **See it in the explorer**. Solana coins and tokens come from the network; Ethereum and BNB tokens are read from the network and kept on this phone (**Older** reads further back); ETH itself comes from Blockscout's public index, with **Older** for more. For BNB and other networks, add an explorer's API in **… → Networks and nodes** (any Etherscan-compatible address with your key, for example BscScan's) and everything received and sent shows; without one, what you sent from here shows. Monero comes from your device's own scan.

## More (…)

- **Public keys** (Monero, Wownero): the address, the public spend key and the public view key — safe to share. The private view key, after you confirm it is you, lets a view-only wallet see what comes in without spending it. Other coins show their addresses.
- **Show recovery phrase**: the 12 words open in Encryption → Key sets. For Monero and Wownero you choose: **12 words** (every wallet of the key set) or **25 words** (that coin's own seed, shown in the sheet).
- **Key set**: which 12 words the wallet uses. Each key set is its own wallets — other addresses, other funds.
- **Networks and nodes**: each network's node, whether it answers, and **Use my node** for your own. For EVM networks, also the **explorer API** that fills the activity.
- **Scan from a date** (Monero): see above.
- **Remove from this phone**: deletes the key set's words from this phone only. The funds stay where they are, and the words bring them back.

## Confirm it is you

Showing words or keys, and sending money, ask first — right in the sheet: your fingerprint or face, or your app-lock PIN on the number pad there (the phone's keyboard does not open).

## Nodes

The app asks public nodes by default: PublicNode for Solana, Ethereum and BNB Smart Chain (the Solana Foundation's own endpoint refuses web browsers, so it is only a fallback), Cake Wallet's node for Monero and the Wownero project's node (node.wownero.org). A node sees your IP address and which addresses you ask about; your own node sees only you. In a browser, a node must allow web pages to ask it — Monero nodes do not, so the web app reads Monero through your Vexyline host. On a phone with your own Monero node set, the phone asks it directly.

Your own Monero or Wownero node: in a browser your host asks it for you (a web page cannot), and the Networks row says whether it answered — and why not, if it did not (the default is used meanwhile). A node of the other network — a Wownero node set as your Monero node — is refused with that reason (it would make every block unreadable). When Solana's public endpoints refuse to give token balances (USDT, USDC), your host asks for them. When a network cannot be reached, a **Try again** button appears under the balance.

**Add a network** (in Networks and nodes) adds any EVM network, as in MetaMask: its name, node address, chain ID, coin symbol and (optional) explorer. The app asks the node for its chain ID first and refuses a node that answers for another chain. Its coin then appears under **+**, and its tokens can be added by address.

## The same wallet in other apps

```figure:steps
key | Solana | In Phantom, Solflare or Backpack: import with the 12 words. The first account is yours (m/44'/501'/0'/0').
layers | Ethereum, BNB | In MetaMask, Rabby or Trust: import with the 12 words. The first account is yours (m/44'/60'/0'/0/0).
lock | Monero | In Cake Wallet: Restore → Monero → BIP39 (12 words). In Feather or Monero GUI: … → Show recovery phrase → 25 words.
words | Wownero | In a Wownero wallet: … → Show recovery phrase → 25 words.
key | Bitcoin | In BlueWallet, Sparrow or Electrum: import the 12 words as a native SegWit (BIP84) wallet.
key | Litecoin | In Electrum-LTC, Trust or Exodus: import the 12 words (native SegWit, m/84'/2'/0').
```

When a wallet asks for a **restore height**, pick a date before your first payment. Earlier is always safe, just slower.

## Keep them safe

- Anyone with your 12 words can take what is in your wallets. Never type them into a website, and never send them to anyone. Vexyline support will never ask for them.

## Where the keys come from

Your wallet keys follow open standards: BIP-39 turns the words into a seed; SLIP-10 and BIP-32 make each coin's key from it.

| Coin | Path | Same as |
| --- | --- | --- |
| Solana | m/44'/501'/0'/0' | Phantom, Solflare, Backpack |
| Ethereum, BNB Smart Chain | m/44'/60'/0'/0/0 | MetaMask, Rabby, Trust |
| Monero | m/44'/128'/0'/0/0, then sc_reduce32 | Cake Wallet (BIP39), Spice, Unstoppable |
| Wownero | m/44'/417'/0'/0/0, then sc_reduce32 | its 25-word seed in any Wownero wallet |
| Bitcoin | m/84'/0'/0'/0/0 (native SegWit) | BlueWallet, Sparrow, Electrum |
| Litecoin | m/84'/2'/0'/0/0 (native SegWit) | Electrum-LTC, Trust, Exodus |
