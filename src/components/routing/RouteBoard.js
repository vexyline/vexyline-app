/**
 * ROUTING, THE SAME EVERYWHERE (round 133 — "it also need to have the same visual logic for server
 * assistant and normal assistant … we could select on default settings … fallback for any routing").
 *
 * A card of jobs. Each row: the job, and who does it — "Default · A → B" (the app's or the server's
 * order) or the order of its own (marked "Own"). Tapping a job opens its ORDER: #1 does it, the next ones
 * when the one before fails or can't be reached; arrows reorder, × removes, the list below adds.
 *
 *   <RouteBoard jobs={['vision', 'image']} t={t} editable
 *     order={(job) => ids}                 the order of its own ([] = none)
 *     inherit={(job) => ({ names }) | null} the default it follows when it has none (null: this IS the default)
 *     nameOf={(job, id) => ({ label, meta })}
 *     options={(job) => [{ id, label, meta }]}
 *     emptyText={(job) => text | null}      what happens with nothing at all (the device's own, or nothing)
 *     max={(job) => n}  onChange={(job, ids) => …}
 *     check={(job, id) => Promise<{ ok, ms, text }>} />   optional: "Check the order" tests each step
 *
 * Used by Settings → Routing, an assistant on this device, a server's Routing and a server's assistant.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import BottomSheet from '../ui/BottomSheet';
import { SheetScroll } from '../sheets/EntitySheetKit';
import { Card, Row } from '../settings/SettingsPrimitives';
import { jobById, jobLabel, JOB_HINTS, chainText, moveStep } from '../../features/routing/jobs';
import { msText } from '../../features/routing/check';

export default function RouteBoard({ jobs, order, inherit, nameOf, options, emptyText, max, onChange, editable = true, t, extraRows = null, check = null }) {
  const theme = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(null);
  const valueOf = (job) => {
    const own = order(job) || [];
    // Round 133: a step whose last check failed is marked (⚠) — a broken fallback is seen from the list.
    const named = (id) => { const n = nameOf(job, id); return n?.warn ? `${n.label} ⚠` : n?.label; };
    if (own.length) return chainText(own.map(named));
    const inh = inherit?.(job);
    const fallback = emptyText?.(job) || t('settings.routing.none', 'None');
    if (inh) return `${t('routing.default', 'Default')} · ${chainText(inh.names) || fallback}`;
    return fallback;
  };
  return (
    <>
      <Card>
        {jobs.map((job) => {
          const own = (order(job) || []).length > 0;
          return (
            <Row key={job} icon={jobById(job)?.icon || 'git-branch'} label={jobLabel(jobById(job), t)} value={valueOf(job)}
              badge={own && inherit?.(job) ? t('routing.own', 'Own') : null}
              onPress={editable ? () => setOpen(job) : undefined} />
          );
        })}
        {extraRows}
      </Card>
      {!!open && (
        <OrderSheet job={open} c={c} t={t} ids={order(open) || []} inherit={inherit?.(open) || null}
          nameOf={(id) => nameOf(open, id)} options={options(open)} emptyText={emptyText?.(open) || null}
          max={max?.(open) || 4} onChange={(ids) => onChange(open, ids)} onClose={() => setOpen(null)}
          check={check ? (id) => check(open, id) : null} />
      )}
    </>
  );
}

/** One job's order. Changes apply at once, like every other setting. */
function OrderSheet({ job, c, t, ids, inherit, nameOf, options, emptyText, max, onChange, onClose, check }) {
  const hint = JOB_HINTS[job];
  const own = ids.length > 0;
  // "Its own" chosen with nothing in it yet: the list below is where the first one comes from.
  const [wantOwn, setWantOwn] = useState(own);
  const showOwn = !inherit || own || wantOwn;
  const left = useMemo(() => options.filter(o => !ids.includes(o.id)), [options, ids]);
  const one = max <= 1;
  // Round 133: "Check the order" — every step tried for real, in turn; its result beside it.
  const [checks, setChecks] = useState({});   // id → 'run' | { ok, ms, text }
  const [checking, setChecking] = useState(false);
  const shown = showOwn ? ids : [];
  const runChecks = async () => {
    if (!check || checking) return;
    setChecking(true);
    setChecks({});
    for (const id of shown) {
      setChecks(cur => ({ ...cur, [id]: 'run' }));
      const r = await check(id).catch(e => ({ ok: false, ms: 0, text: String(e?.message || e) }));
      setChecks(cur => ({ ...cur, [id]: r }));
    }
    setChecking(false);
  };
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.72} eager
      header={(
        <View style={st.head}>
          <View style={[st.headIcon, { backgroundColor: c.accentMuted }]}><Feather name={jobById(job)?.icon || 'git-branch'} size={18} color={c.accent} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{jobLabel(jobById(job), t)}</Text>
            {!!hint && <Text style={[st.sub, { color: c.textSecondary }]} numberOfLines={2}>{hint(t)}</Text>}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')} style={st.x}>
            <Feather name="x" size={20} color={c.textSecondary} />
          </Pressable>
        </View>
      )}>
      <SheetScroll>
        <View style={st.body}>
          {!!inherit && (
            <View style={st.modes}>
              <Mode c={c} on={!showOwn} icon="corner-up-left" title={t('routing.useDefault', 'Use the default')}
                text={chainText(inherit.names) || emptyText || t('settings.routing.none', 'None')}
                onPress={() => { setWantOwn(false); if (own) onChange([]); }} />
              <Mode c={c} on={showOwn} icon="sliders" title={t('routing.ownOrder', 'Its own order')}
                text={own ? chainText(ids.map(id => nameOf(id)?.label)) : t('routing.ownHint', 'Pick below — for this one only')}
                onPress={() => setWantOwn(true)} />
            </View>
          )}

          {showOwn && (
            <>
              <Text style={[st.label, { color: c.textGhost }]}>{one ? t('routing.choice', 'Chosen') : t('routing.order', 'Order')}</Text>
              {!ids.length ? (
                <View style={[st.empty, { borderColor: c.border }]}>
                  <Feather name="info" size={14} color={c.textGhost} />
                  <Text style={{ color: c.textSecondary, fontSize: 13, flex: 1 }}>
                    {emptyText ? t('routing.emptyDevice', 'Nothing chosen: {{what}}', { what: emptyText }) : t('routing.emptyNone', 'Nothing chosen yet')}
                  </Text>
                </View>
              ) : (
                <View style={[st.list, { borderColor: c.border, backgroundColor: c.bgSurface || c.bgElevated }]}>
                  {ids.map((id, i) => {
                    const n = nameOf(id) || { label: id };
                    return (
                      <View key={id} style={[st.step, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                        <View style={[st.num, { backgroundColor: i === 0 ? c.accent : c.bgElevated, borderColor: c.border }]}>
                          <Text style={{ color: i === 0 ? c.bgBase : c.textSecondary, fontSize: 12, fontWeight: '800' }}>{i + 1}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{n.label}</Text>
                          <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>
                            {[n.meta, i === 0 ? t('routing.first', 'does it') : t('routing.ifBefore', 'if the one above fails')].filter(Boolean).join(' · ')}
                          </Text>
                          <CheckLine c={c} t={t} r={checks[id]} />
                        </View>
                        {!one && (
                          <>
                            <Tap c={c} icon="chevron-up" off={i === 0} label={t('routing.up', 'Earlier')} onPress={() => onChange(moveStep(ids, i, -1))} />
                            <Tap c={c} icon="chevron-down" off={i === ids.length - 1} label={t('routing.down', 'Later')} onPress={() => onChange(moveStep(ids, i, 1))} />
                          </>
                        )}
                        <Tap c={c} icon="x" label={t('routing.remove', 'Remove')} onPress={() => onChange(ids.filter(x => x !== id))} />
                      </View>
                    );
                  })}
                </View>
              )}

              {!!check && ids.length > 0 && (
                <Pressable onPress={runChecks} disabled={checking} accessibilityRole="button"
                  style={({ pressed }) => [st.checkBtn, { borderColor: c.border }, pressed && { backgroundColor: c.bgElevated }, checking && { opacity: 0.6 }]}>
                  <Feather name={checking ? 'loader' : 'activity'} size={15} color={c.accent} />
                  <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13.5 }}>
                    {checking ? t('routing.checking', 'Checking…') : t('routing.check', 'Check the order')}
                  </Text>
                </Pressable>
              )}

              {(ids.length < max || one) && left.length > 0 && (
                <>
                  <Text style={[st.label, { color: c.textGhost }]}>
                    {one ? t('routing.pick', 'Choose') : ids.length ? t('routing.addFallback', 'Add a fallback') : t('routing.pickFirst', 'Choose the first')}
                  </Text>
                  <View style={[st.list, { borderColor: c.border, backgroundColor: c.bgSurface || c.bgElevated }]}>
                    {left.map((o, i) => (
                      <Pressable key={o.id} onPress={() => onChange(one ? [o.id] : [...ids, o.id])} accessibilityRole="button"
                        style={({ pressed }) => [st.step, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { backgroundColor: c.bgElevated }]}>
                        <View style={[st.num, { borderColor: c.border, borderStyle: 'dashed' }]}><Feather name="plus" size={13} color={c.accent} /></View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: c.textPrimary, fontSize: 15 }} numberOfLines={1}>{o.label}</Text>
                          {!!o.meta && <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>{o.meta}</Text>}
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              {!options.length && (
                <Text style={[st.note, { color: c.textGhost }]}>{t('routing.noneCan', 'None of the providers can do this yet — add one in Providers.')}</Text>
              )}
            </>
          )}

          <Text style={[st.note, { color: c.textGhost }]}>
            {one ? t('routing.oneNote', 'One only: what it makes has to come from the same model every time.')
              : t('routing.orderNote', '#1 does it. When it fails or can\'t be reached, #2 is tried, then #3 — the job is done by the first that can.')}
          </Text>
        </View>
      </SheetScroll>
    </BottomSheet>
  );
}

/** A step's check: running, "✓ answers · 412 ms", or "✗ why". */
function CheckLine({ c, t, r }) {
  if (!r) return null;
  if (r === 'run') return <Text style={{ color: c.textGhost, fontSize: 12, marginTop: 2 }}>{t('routing.checkingStep', 'Trying it…')}</Text>;
  return (
    <Text style={{ color: r.ok ? (c.online || c.accent) : c.danger, fontSize: 12, marginTop: 2 }} numberOfLines={2}>
      {r.ok ? `✓ ${t('routing.answers', 'answers')} · ${msText(r.ms)}` : `✗ ${r.text || t('routing.noAnswer', 'did not answer')}`}
    </Text>
  );
}

function Mode({ c, on, icon, title, text, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }}
      style={[st.mode, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
      <View style={st.modeTop}>
        <Feather name={icon} size={14} color={on ? c.accent : c.textSecondary} />
        <Text style={{ color: on ? c.textPrimary : c.textSecondary, fontWeight: '700', fontSize: 13.5, flex: 1 }} numberOfLines={1}>{title}</Text>
        <Feather name={on ? 'check-circle' : 'circle'} size={15} color={on ? c.accent : c.textGhost} />
      </View>
      <Text style={{ color: c.textSecondary, fontSize: 12.5 }} numberOfLines={2}>{text}</Text>
    </Pressable>
  );
}

function Tap({ c, icon, label, onPress, off = false }) {
  return (
    <Pressable onPress={off ? undefined : onPress} disabled={off} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.tap, pressed && { backgroundColor: c.bgElevated }, off && { opacity: 0.25 }]}>
      <Feather name={icon} size={17} color={c.textSecondary} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 },
  headIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  x: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 28, gap: 10 },
  modes: { flexDirection: 'row', gap: 10 },
  mode: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
  modeTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8 },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  num: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  tap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: 14, padding: 14 },
  note: { fontSize: 12.5, lineHeight: 18, marginTop: 6 },
  checkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, height: 40, marginTop: 2 },
});
