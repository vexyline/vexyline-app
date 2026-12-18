/**
 * A coin's mark (cryptocurrency-icons, CC0 — coinMarks.js). Round 99: tokens (USDC, USDT) wear their
 * own mark with the network's small mark in the corner (USDT on Solana ≠ USDT on Ethereum); an
 * unknown token: its ticker in a plain badge.
 *   <CoinMark chain="sol" />                          a network's coin
 *   <CoinMark asset={{ chain:'sol', symbol:'USDC', kind:'spl' }} />
 */
import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SOL_SVG, XMR_SVG, ETH_SVG, WOW_SVG, BNB_SVG, USDC_SVG, USDT_SVG, BTC_SVG, LTC_SVG } from './coinMarks';

const SVG = { sol: SOL_SVG, xmr: XMR_SVG, eth: ETH_SVG, wow: WOW_SVG, bsc: BNB_SVG, usdc: USDC_SVG, usdt: USDT_SVG, btc: BTC_SVG, ltc: LTC_SVG };

function Badge({ text, size, c }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c?.bgElevated || '#222', borderWidth: 1, borderColor: c?.border || '#444', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: Math.max(8, size * 0.3), fontWeight: '800', letterSpacing: -0.3, color: c?.textPrimary || '#fff' }} numberOfLines={1}>{String(text).toUpperCase().slice(0, 4)}</Text>
    </View>
  );
}

function CoinMark({ chain, asset = null, size = 28, c }) {
  if (!asset || asset.kind === 'coin') {
    const id = asset?.chain || chain;
    return SVG[id] ? <SvgXml xml={SVG[id]} width={size} height={size} /> : <Badge text={id} size={size} c={c} />;
  }
  const own = SVG[String(asset.symbol || '').toLowerCase()];
  const net = SVG[asset.chain];
  const small = Math.round(size * 0.44);
  return (
    <View style={{ width: size, height: size }}>
      {own ? <SvgXml xml={own} width={size} height={size} /> : <Badge text={asset.symbol} size={size} c={c} />}
      {!!net && (
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: small + 2, height: small + 2, borderRadius: (small + 2) / 2, backgroundColor: c?.bgBase || '#000', alignItems: 'center', justifyContent: 'center' }}>
          <SvgXml xml={net} width={small} height={small} />
        </View>
      )}
    </View>
  );
}
export default memo(CoinMark);
