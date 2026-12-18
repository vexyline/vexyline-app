/**
 * One message that cannot be drawn (round 82): a short line in its place — not the whole room
 * ("This screen hit a problem" for a file attachment that came without its name).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { t as tx } from '../../../i18n';

export default class BubbleBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(e) { console.warn('[room] a message could not be drawn', this.props.id, e?.message); }

  componentDidUpdate(prev) { if (prev.version !== this.props.version && this.state.failed) this.setState({ failed: false }); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        <Text style={{ fontSize: 12.5, fontStyle: 'italic', color: this.props.color || '#888' }}>
          {tx('room.ui.bubbleFailed', 'This message could not be shown')}
        </Text>
      </View>
    );
  }
}
