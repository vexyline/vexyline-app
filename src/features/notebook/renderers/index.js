/**
 * Renderer registry, keyed by the `layout` from artifactKind.
 *
 * Contract — every renderer exports:
 *   normalize(artifact) -> data     payload shape, computed once
 *   Body({ data, theme, accent, tr, artifact })
 *   toPlainText(data, artifact)     for copy / share
 *
 * Adding a type: add a KINDS entry with a layout, add the module, register it
 * here. Nothing else in the app switches on artifact.type.
 */
import * as prose from './prose';
import * as words from './words';
import * as quiz from './quiz';
import * as audio from './audio';
import * as document from './document';
import * as image from './image';
import * as video from './video';
import * as app from './app';
import * as model3d from './model3d';

const RENDERERS = { prose, words, quiz, audio, document, image, video, app, model3d };

export function rendererFor(layout) {
  return RENDERERS[layout] || prose;
}

/**
 * Renderers whose payload didn't parse fall back to prose rather than showing
 * nothing — a quiz saved as plain text is still readable.
 */
export function resolveRenderer(artifact, layout) {
  const primary = rendererFor(layout);
  const data = primary.normalize(artifact);
  if (!data.isEmpty) return { renderer: primary, data };
  const fallback = prose.normalize(artifact);
  return fallback.isEmpty
    ? { renderer: primary, data, empty: true }
    : { renderer: prose, data: fallback, degraded: true };
}
