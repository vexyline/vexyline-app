# Board games
When: chess, checkers, draughts, go, board game, chessboard, pgn, fen, stockfish, evaluation, eval bar, analysis, opening, puzzle, tactics, rating, elo, game review
Summary: How a board game is built in Vexyline — its parts (rules, match, online, record, evaluation, looks, an assistant drawing on the board), safe online turns, and how to grow it.
Parent: Building apps

## How a whole board game is put together
Start from the `board` template and grow it into these modules — the shape of **Vexyline Chess** (a separate app, imported as its `.zip`; when the person has it in their Library, `open_app` it and read these files before building something similar):
| file | what it is |
|---|---|
| `src/lib/rules.js` | ALL the rules, pure: positions in and out (FEN), `legal(pos)`, `play(pos, move)`, notation (SAN, UCI), how a game ends, `hashOf(pos)`, PGN in and out (skipping comments and variations). Check it with perft counts (the start position: 20, 400, 8902). |
| `src/lib/match.js` | a game as ACTIONS: `newMatch`, `check(m, action, by)` → why not / null, `apply`, `moveAction`, `replay(base, moves)`, `pgnOf`, `seats` |
| `src/lib/net.js` | the transport: `vexy.net` (see "App networking") |
| `src/lib/ai.js` | a practice opponent (alpha-beta, levels), `evaluate(pos)` |
| `src/lib/engines.js` | engines in one shape (`analyse(fen)`): built-in, the cloud, Stockfish on the device, your own network — read **Engines and models in apps** |
| `src/lib/eval.js` | an evaluation bar: an engine's numbers when available (for chess, the Lichess cloud's Stockfish for known positions), else the app's own estimate — always labelled which |
| `src/lib/stats.js` | the record: an Elo-like rating, wins/draws/losses, opponents, the last games — shared with assistants |
| `src/lib/marks.js` | what assistants may draw (below), checked, and square → pixel helpers |
| `src/looks.js` | LOOKS as data: boards (squares, highlights, frame) and piece sets (size, fill, outline, glow, shadow, an optional disc) — a new theme is one more entry; the choice saved as `look` |
| `src/board.js` | the board scene in the chosen look: squares, last move, check, targets, pieces, marks on top |
| `src/main.js` | screens: home, lobby, game, record, open a game |

Keep the pure modules free of drawing and network: they can then be tested outside the app.

## Safe turns (online)
A move is registered only when ALL hold — both devices run the same `check`:
1. the sender is the player whose turn it is (the id comes from the host's relay, not from the message),
2. it is the NEXT ply (`action.ply === moves.length` — never applied twice or out of order),
3. it was made from the same position (`action.hash === hashOf(position)`),
4. it is legal.
A device that gets `ply` / `position` asks `{ type: 'sync?' }`; the answer's moves are accepted only when they EXTEND its own, and every one is replayed through `check`. Keep this for any turn-based game: sequence number + state hash + legality + sender.

## An assistant draws on the board
The app shares `board` (`fen`, `pgn`, who you are, what it accepts) and accepts `requests`. An assistant writes (send_to_app):
```json
{ "marks": { "arrows": [{ "from": "g1", "to": "f3", "color": "green" }], "squares": [{ "sq": "f7", "color": "red" }],
             "heat": { "d5": 0.9, "e4": 0.6 }, "labels": [{ "sq": "g5", "text": "!" }], "note": "One line under the board." },
  "look": { "board": "walnut", "pieces": "classic" },
  "fen": "optional position to show", "moves": ["e2e4", "e7e5"], "pgn": "optional game to open", "clear": true }
```
Colours: green, red, blue, yellow, purple, orange. Teach ONE idea per drawing: a plan (arrows), a weakness (squares), control (heat), a key move (label). For pattern training: show a position, mark the pattern's squares, and ask the person to find the move before showing the arrow.

## Reading games from other apps
PGN from Lichess, Chess.com or any app: paste it, pick a file, or send it in `requests.pgn`. `fromPgn` reports the move it could not play.

## Growing it
- Clocks: put `{ base, inc }` in the match and the remaining time in each move action; the receiver checks it did not grow.
- Puzzles: a FEN and the solution moves; `check` each answer with `fromUci`.
- Another game (checkers, go): the same split — pure rules, actions with `check/apply`, the same net and marks — drawn with the same board helpers.
