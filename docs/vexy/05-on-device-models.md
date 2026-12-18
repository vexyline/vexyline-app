# Models on this device

On-device models run on your phone, work offline and cost nothing per message. They are smaller than cloud models, so answers are simpler.

## Find and switch models

1. Open **Settings** → **Models on this device**.
2. Pick a kind: **Assistant models** (answers, rewriting, intent, on-device translation), **Speech recognition**, or **Voices**. Each row shows the model in use and how many are on the phone.
3. On the kind's page, type in **Search models** to find one. For voices, the language chips filter by language.
4. Tap a model to download it. Tap **Switch** on a downloaded model to use it.

Switching reloads only that kind of model: changing the voice doesn't reload the assistant model, and you stay on the page. The app only asks first if a reply is being written on the current assistant model, because switching stops it.

The model **in use** can't be deleted; switch to another first, then **Delete**. A model the phone has loaded stays marked as downloaded, even after you switch away from it.

Downloads can be several hundred megabytes. Use Wi-Fi.

## Needs a development build

On-device models need the full app build. In Expo Go (a development preview) they show **Needs a dev build**; use a cloud provider there instead.

## When the device answers

Assistants answer on the device when **Answers with** includes **On this device**, when nothing else is chosen and no provider is set for **Assistant replies**, or when the chosen cloud provider fails and an on-device model is next in line.

The web version has no on-device models: a browser can't run them.


## Semantic search on this phone

Settings → **Models** → **Semantic search** lets assistants find passages in your Library and documents by what they *mean*, not only by matching words. Pick a model (MiniLM is small and fast; MPNet is more accurate and larger); it downloads once, runs on your phone, and your documents are indexed in the background as soon as it's ready. Until then, search works by words as before. These models are best for English.

## Any GGUF model (llama.cpp)

Settings → **Models on this device** → **GGUF models** (on the desktop app, **Models on this device** opens
them directly) runs any GGUF model with llama.cpp — Qwen, Gemma, Llama, Phi, Mistral, the small
DeepSeek-R1 models and thousands more from Hugging Face:

**Start here** is the quickest way: one tap takes the Qwen3 size this device runs well (0.6B to 8B, by its memory — an open model, Apache-2.0, that uses tools and speaks many languages), downloads the file that fits and puts it in use. Or choose any other:

1. Search **Hugging Face** (the most downloaded first) and open a repository: each file shows its
   quantization (Q4_K_M, Q8_0…), its size and whether it **fits** this device's memory; **Best here**
   marks the one to take. The repository's licence is shown — some models are for non-commercial use.
2. Tap a file to download it. Big files take a while; an interrupted download resumes. On the desktop
   app each file is checked against the SHA-256 Hugging Face lists for it.
3. Tap the model under **On this device**: it is **In use** — the "On this device" connection answers
   with it, everywhere the device's own model is used (fallback, encrypted rooms, assistants set to a
   device model). It loads on the first message and stays loaded; tap it again to stop using it.

**Add a .gguf file** uses one you already have (the desktop app uses it where it is; a phone copies it).
Models that need a Hugging Face account and accepted terms say so: download those on Hugging Face and
add the file.

On a phone, llama.cpp uses the GPU where it can (iPhone; Adreno GPUs on Android), else the CPU. A phone
with 8 GB of memory runs models up to about 3–4 GB well; the size line says what fits yours.

**The GPU by default.** On the desktop app llama.cpp puts as much of the model on the graphics card as
its memory holds — Vulkan on Windows and Linux (NVIDIA, AMD, Intel), Metal on Macs — and the rest on the
CPU. The GGUF page shows **Runs on**: the GPU it sees, and once a model is loaded, **On the GPU** with
the card and how many layers are on it. If the GPU cannot start (an old or broken driver), the CPU
answers instead and the page says why. **Graphics card (GPU)** → **Off — the CPU only** never uses it.
On Linux, the GPU needs its Vulkan driver (Mesa's, or NVIDIA's).


**llama.cpp itself** comes with the desktop app. Where it has none — a build of your own, say — the app gets llama.cpp's official build for this computer (Vulkan on Windows and Linux, Metal on Apple silicon) from its releases on GitHub the first time a model starts, or with **Get llama.cpp for this computer** on the GGUF page; the page shows the download. Intel Macs: `brew install llama.cpp`, and the app uses that one.

**Chat models only.** Hugging Face's GGUF search also lists speech models (Whisper, Qwen3-ASR…), picture models and embedding models; llama.cpp's server can't answer with them. The app marks them (**Speech model — not for chat**) and asks before downloading one; the desktop app also reads the type from the file itself, so one already downloaded is never started as a chat model — the model you used before answers again. For voice, the app has its own speech recognition.
