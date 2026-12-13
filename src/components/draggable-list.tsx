import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, View, type LayoutChangeEvent } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/ui/theme';

interface DragState {
  key: string;
  from: number;
  to: number;
  dy: number;
  height: number;
}

interface Session {
  key: string;
  from: number;
  to: number;
  startY: number;
  keys: string[];
  layouts: Map<string, { y: number; height: number }>;
}

export interface DragRenderInfo {
  /** Drag handle to place inside the item. Press and drag it to move the item. */
  handle: ReactNode;
  dragging: boolean;
  index: number;
}

/**
 * Vertical list with drag-and-drop reordering via a handle. Neighbours slide out of the way while dragging,
 * and the new order is shown immediately (optimistically) until fresh `items` arrive.
 * Screen readers get "Move up" / "Move down" actions on each handle.
 */
export function DraggableList<T>({
  items,
  keyOf,
  renderItem,
  onReorder,
  onDragActiveChange,
  gap = 12,
}: {
  items: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T, info: DragRenderInfo) => ReactNode;
  /** Called with the full new key order. */
  onReorder: (keys: string[]) => void;
  /** Lets the parent disable scrolling while an item is being dragged. */
  onDragActiveChange?: (active: boolean) => void;
  gap?: number;
}) {
  const theme = useTheme();
  const { t } = useT();
  const [optimistic, setOptimistic] = useState<{ basedOn: T[]; keys: string[] } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const layouts = useRef(new Map<string, { y: number; height: number }>());
  const session = useRef<Session | null>(null);

  const byKey = new Map(items.map((item) => [keyOf(item), item]));
  const baseKeys = items.map(keyOf);
  const keys =
    optimistic && optimistic.basedOn === items && optimistic.keys.length === baseKeys.length
      ? optimistic.keys
      : baseKeys;

  const commit = (next: string[]) => {
    setOptimistic({ basedOn: items, keys: next });
    onReorder(next);
  };

  const begin = (key: string, pageY: number) => {
    const from = keys.indexOf(key);
    const snapshot = new Map(layouts.current);
    const layout = snapshot.get(key);
    if (from < 0 || !layout) return;
    session.current = { key, from, to: from, startY: pageY, keys, layouts: snapshot };
    setDrag({ key, from, to: from, dy: 0, height: layout.height });
    onDragActiveChange?.(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const move = (pageY: number) => {
    const s = session.current;
    if (!s) return;
    const dy = pageY - s.startY;
    const dragged = s.layouts.get(s.key)!;
    const center = dragged.y + dragged.height / 2 + dy;
    let to = 0;
    s.keys.forEach((k, i) => {
      if (i === s.from) return;
      const l = s.layouts.get(k);
      if (l && l.y + l.height / 2 < center) to++;
    });
    if (to !== s.to) {
      s.to = to;
      Haptics.selectionAsync().catch(() => {});
    }
    setDrag((d) => (d ? { ...d, dy, to } : d));
  };

  const end = () => {
    const s = session.current;
    session.current = null;
    setDrag(null);
    onDragActiveChange?.(false);
    if (!s || s.to === s.from) return;
    const next = s.keys.filter((k) => k !== s.key);
    next.splice(s.to, 0, s.key);
    commit(next);
  };

  const moveByOne = (key: string, delta: -1 | 1) => {
    const i = keys.indexOf(key);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= keys.length) return;
    const next = [...keys];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  return (
    <View style={{ gap }}>
      {keys.map((key, index) => {
        const item = byKey.get(key);
        if (item === undefined) return null;
        const isDragged = drag?.key === key;
        let offset = 0;
        if (drag && !isDragged) {
          const step = drag.height + gap;
          if (drag.from < drag.to && index > drag.from && index <= drag.to) offset = -step;
          if (drag.to < drag.from && index >= drag.to && index < drag.from) offset = step;
        }
        const handle = (
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t('a11y.reorder')}
            accessibilityHint={t('a11y.reorderHint')}
            accessibilityActions={[
              { name: 'increment', label: t('common.moveDown') },
              { name: 'decrement', label: t('common.moveUp') },
            ]}
            onAccessibilityAction={(e) => moveByOne(key, e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
            hitSlop={10}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => begin(key, e.nativeEvent.pageY)}
            onResponderMove={(e) => move(e.nativeEvent.pageY)}
            onResponderRelease={end}
            onResponderTerminate={end}
            style={{ padding: 6, borderRadius: 10, backgroundColor: isDragged ? theme.accentSoft : 'transparent' }}>
            <Ionicons name="reorder-three" size={24} color={isDragged ? theme.accentText : theme.textMuted} />
          </View>
        );
        return (
          <DragItem
            key={key}
            offset={isDragged ? drag.dy : offset}
            immediate={isDragged || !drag}
            lifted={isDragged}
            onLayout={(e) => {
              layouts.current.set(key, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height });
            }}>
            {renderItem(item, { handle, dragging: isDragged, index })}
          </DragItem>
        );
      })}
    </View>
  );
}

function DragItem({
  offset,
  immediate,
  lifted,
  onLayout,
  children,
}: {
  offset: number;
  immediate: boolean;
  lifted: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (immediate) y.setValue(offset);
    else Animated.timing(y, { toValue: offset, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [y, offset, immediate]);
  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        { transform: [{ translateY: y }, { scale: lifted ? 1.02 : 1 }] },
        lifted && {
          zIndex: 10,
          elevation: 10,
          shadowColor: '#000',
          shadowOpacity: 0.35,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
        },
      ]}>
      {children}
    </Animated.View>
  );
}
