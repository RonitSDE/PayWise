import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { colors, elevation } from '../theme/theme'

export interface Step {
  label: string
  done: boolean
}

/** The payday journey, so the user always knows where they are. */
export function Stepper({ steps }: { steps: Step[] }) {
  const current = steps.findIndex((s) => !s.done)
  return (
    <View
      style={styles.stepper}
      accessibilityLabel={`Step ${current === -1 ? steps.length : current + 1} of ${steps.length}`}
    >
      {steps.map((step, i) => {
        const isCurrent = i === current
        return (
          <View key={step.label} style={styles.step}>
            {i > 0 && (
              <View style={[styles.connector, steps[i - 1]!.done && { backgroundColor: colors.accent }]} />
            )}
            <View
              style={[
                styles.dot,
                step.done && { backgroundColor: colors.accent, borderColor: colors.accent },
                isCurrent && { borderColor: colors.accent },
              ]}
            >
              <Text
                style={[styles.dotText, { color: step.done ? colors.bg : isCurrent ? colors.accent : colors.muted }]}
              >
                {step.done ? '✓' : i + 1}
              </Text>
            </View>
            <Text style={[styles.label, (step.done || isCurrent) && { color: colors.ink }]}>{step.label}</Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    paddingVertical: 14,
    ...elevation,
  },
  // Spans the gap between the previous circle and this one, stopping short of both (circle radius 13 + 4 gap).
  connector: {
    position: 'absolute',
    top: 12,
    left: '-50%',
    right: '50%',
    marginLeft: 17,
    marginRight: 17,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.line,
  },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { fontSize: 11, fontWeight: '900' },
  label: { fontSize: 10, fontWeight: '700', color: colors.muted },
})
