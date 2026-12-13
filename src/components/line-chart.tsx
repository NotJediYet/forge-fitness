import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { useT } from '@/i18n';
import { AppText } from '@/ui/primitives';
import { radius, useTheme } from '@/ui/theme';

export interface ChartPoint {
  x: number; // timestamp
  y: number;
  label: string; // e.g. "Dec 9"
}

const PAD = { top: 16, right: 18, bottom: 26, left: 44 };

/** Rounds a raw step up to 1, 2, 2.5 or 5 × 10^n so tick labels are clean numbers. */
function niceStep(range: number, count: number): number {
  const raw = range / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
}

/**
 * Single-series line chart: 2px line, faint area wash, hairline grid, ringed end-dot with
 * a direct label on the latest value, and a press-and-drag crosshair with a tooltip.
 */
export function LineChart({
  points,
  formatValue,
  formatTick,
  height = 220,
}: {
  points: ChartPoint[];
  formatValue: (y: number) => string;
  formatTick?: (y: number) => string;
  height?: number;
}) {
  const theme = useTheme();
  const { t } = useT();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (!width || points.length === 0) return null;
    const plotW = width - PAD.left - PAD.right;
    const plotH = height - PAD.top - PAD.bottom;
    const ys = points.map((p) => p.y);
    let lo = Math.min(...ys);
    let hi = Math.max(...ys);
    if (lo === hi) {
      const pad = Math.abs(hi) * 0.1 || 1;
      lo -= pad;
      hi += pad;
    }
    const step = niceStep(hi - lo, 3);
    const min = Math.max(0, Math.floor(lo / step) * step);
    const max = Math.ceil(hi / step) * step;
    const ticks: number[] = [];
    for (let v = min; v <= max + step / 2; v += step) ticks.push(v);

    const x0 = points[0].x;
    const x1 = points[points.length - 1].x;
    const sx = (x: number) => PAD.left + (x1 === x0 ? plotW / 2 : ((x - x0) / (x1 - x0)) * plotW);
    const sy = (y: number) => PAD.top + plotH - ((y - min) / (max - min || 1)) * plotH;
    const coords = points.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
    const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const baseY = PAD.top + plotH;
    const area =
      coords.length > 1
        ? `${line} L${coords[coords.length - 1].x.toFixed(1)},${baseY} L${coords[0].x.toFixed(1)},${baseY} Z`
        : '';
    return { coords, line, area, ticks, sy, baseY, plotW };
  }, [width, height, points]);

  const nearest = (x: number): number | null => {
    if (!geometry) return null;
    let best = 0;
    for (let i = 1; i < geometry.coords.length; i++) {
      if (Math.abs(geometry.coords[i].x - x) < Math.abs(geometry.coords[best].x - x)) best = i;
    }
    return best;
  };

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const last = points.length - 1;
  const shown = active ?? last;

  return (
    <View
      style={{ height }}
      onLayout={onLayout}
      accessible
      accessibilityLabel={t('a11y.chart', {
        n: points.length,
        latest: points.length ? formatValue(points[last].y) : '–',
      })}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => setActive(nearest(e.nativeEvent.locationX))}
      onResponderMove={(e) => setActive(nearest(e.nativeEvent.locationX))}
      onResponderRelease={() => setActive(null)}
      onResponderTerminate={() => setActive(null)}>
      {geometry && (
        <Svg width={width} height={height}>
          {geometry.ticks.map((v) => (
            <Line
              key={`g${v}`}
              x1={PAD.left}
              x2={width - PAD.right}
              y1={geometry.sy(v)}
              y2={geometry.sy(v)}
              stroke={theme.border}
              strokeWidth={1}
            />
          ))}
          {geometry.ticks.map((v) => (
            <SvgText
              key={`t${v}`}
              x={PAD.left - 8}
              y={geometry.sy(v) + 4}
              fontSize={11}
              fill={theme.textFaint}
              textAnchor="end">
              {(formatTick ?? formatValue)(v)}
            </SvgText>
          ))}
          <SvgText x={PAD.left} y={height - 6} fontSize={11} fill={theme.textFaint} textAnchor="start">
            {points[0].label}
          </SvgText>
          {last > 0 && (
            <SvgText x={width - PAD.right} y={height - 6} fontSize={11} fill={theme.textFaint} textAnchor="end">
              {points[last].label}
            </SvgText>
          )}
          {geometry.area ? <Path d={geometry.area} fill={theme.chart} fillOpacity={0.1} /> : null}
          {geometry.coords.length > 1 && (
            <Path
              d={geometry.line}
              stroke={theme.chart}
              strokeWidth={2}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {active != null && (
            <Line
              x1={geometry.coords[active].x}
              x2={geometry.coords[active].x}
              y1={PAD.top}
              y2={geometry.baseY}
              stroke={theme.textMuted}
              strokeWidth={1}
            />
          )}
          <Circle
            cx={geometry.coords[shown].x}
            cy={geometry.coords[shown].y}
            r={5}
            fill={theme.chart}
            stroke={theme.surface}
            strokeWidth={2}
          />
        </Svg>
      )}
      {geometry && (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              backgroundColor: active != null ? theme.surfaceHigh : 'transparent',
              top: Math.max(0, geometry.coords[shown].y - 46),
              left: Math.min(Math.max(PAD.left, geometry.coords[shown].x - 60), width - 128),
            },
          ]}>
          <AppText variant="label">{formatValue(points[shown].y)}</AppText>
          {active != null && (
            <AppText variant="caption" tone="muted">
              {points[shown].label}
            </AppText>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    width: 120,
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
});
