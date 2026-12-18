# Engines and models in apps
When: stockfish, chess engine, uci, engine, neural network, nn, onnx, model in app, machine learning, ml, train a model, training, pytorch, tensorflow, inference, webassembly, wasm, worker, ai opponent, evaluate positions
Summary: How an app runs a real engine (Stockfish over UCI in a worker) or YOUR neural network (ONNX in the browser), and how an assistant trains one on a machine and puts it in the app.
Parent: Building apps

Vexyline Chess does all of this — `src/lib/engines.js` and `training/` — open it when the person has it.

## One shape for every engine
```js
// engine.analyse(fen, { depth, ms }) → { cp | mate (from White's side), best, depth, pv, source }
//   builtin  the app's own search — always there, offline
//   cloud    an online service (for chess: the Lichess cloud, known positions only)
//   stockfish  a real engine on the device, in a worker
//   network  the person's own neural network (ONNX)
```
Screens only call `analyse`; switching engines is a setting (saved), and the label always says which engine answered.

## A UCI engine (Stockfish) in a worker
- **Load it only when chosen**, from a fixed address, and say so ("downloads about 2 MB the first time"). Never bundle it: Stockfish is **GPL-3.0** — running it as a separate program over UCI keeps your app's licence your own; copying its code into the app does not.
- The npm package `stockfish` has single-thread builds that need no special headers: `bin/stockfish-<v>-lite-single.js` + `.wasm`. Its script finds the .wasm from the worker's address after `#`:
```js
const js = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/stockfish-19-lite-single.js';
const wasm = js.replace(/\.js$/, '.wasm');
const blob = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(js)});`], { type: 'application/javascript' }));
const worker = new Worker(`${blob}#${encodeURIComponent(wasm)}`);
worker.onmessage = (e) => onLine(String(e.data));
worker.postMessage('uci');           // → … 'uciok'
worker.postMessage('isready');       // → 'readyok'
worker.postMessage('position fen ' + fen);
worker.postMessage('go depth 16 movetime 2500');   // → 'info … score cp 34 … pv e7e5 …' … 'bestmove e7e5'
```
- Parse `info` lines with a PURE function (tested): depth, `score cp N` / `score mate N` (from the side to move — flip for Black), skip `lowerbound`/`upperbound`, `pv`. One search at a time: queue requests; `stop` when the position changes; `quit` + `terminate` when leaving.
- Multi-threaded builds need cross-origin isolation (COOP/COEP) — not available in apps; use `-single`.

## Your own neural network (ONNX)
- Run it with **onnxruntime-web**, loaded when chosen: `const ort = await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.mjs')`; `ort.InferenceSession.create(urlOrBytes)`; `session.run({ input: new ort.Tensor('float32', x, [1, n]) })`.
- **Fix the contract in writing** (README + the training script + a pure `encode()` in the app, tested): the input's name and shape, what each number means, the output's name and range. Example (chess value net): `board` 1 × 769 = 12 piece planes × 64 squares (a8 … h1) + side to move; `value` 1 × 1 in −1…1 (White's view).
- The model comes from the person: a picked `.onnx` file (`vexy.pickFile({ accept: '.onnx' })` → bytes) or an **https** address an assistant sends (check it: https and `.onnx`, nothing else). Never a script.
- A value network alone plays by looking one move ahead (value every reply, keep the best); a search on top makes it stronger — a next step, said honestly.

## Training it (an assistant on a machine)
1. Put a script in the project (`training/train.py`) that reads the person's data (PGN games, CSVs…), builds examples in EXACTLY the app's `encode()` format, trains (PyTorch), and exports ONNX with the agreed names: `torch.onnx.export(net, torch.zeros(1, n), out, input_names=['board'], output_names=['value'], opset_version=17)`.
2. With Commands on, run it on the person's computer or a Cloud machine: `pip install torch python-chess onnx`, then `python training/train.py games.pgn --out model.onnx`. Report the loss per epoch and the file's size.
3. Give the person the model: save it to the Library, or put it online (a website project → Go online) and send the app its https address (for Vexyline Chess: requests `{ "engine": { "kind": "network", "network": "https://…/model.onnx" } }`).
4. Test it in the app on known positions (a free queen should be taken). Say what was VERIFIED and what is NOT TESTED.
Better models: label with a strong engine's scores instead of game results, more data, a bigger net, a search on top.

## Always
- Pure parts (parsing UCI, encoding inputs, converting outputs) live in `src/lib` and are tested in Node.
- An engine that fails falls back (cloud → estimate) and the screen says why.
- Downloads are the person's choice, named on screen, from fixed addresses. No secrets, no telemetry.
