/** "Technical details": the recent diagnostics log, shown after a failure in development builds only. */
import { useState, useSyncExternalStore } from 'react'
import { Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { diagnostics } from '../services/diagnostics'
import { colors, radius, text } from '../theme/theme'

export function DiagnosticsPanel() {
  const [open, setOpen] = useState(false)
  const entries = useSyncExternalStore(diagnostics.subscribe, diagnostics.entries)
  // Release builds never show the log: users see only the plain-language notice. Development builds keep it for debugging.
  if (!__DEV__ || entries.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(!open)}>
        <Text style={[text.link, { textAlign: 'center' }]}>{open ? 'Hide technical details' : 'Show technical details'}</Text>
      </Pressable>
      {open && (
        <View style={styles.box}>
          {entries.map((entry, i) => (
            <Text key={i} selectable style={styles.line}>
              {entry.at} {entry.message}
            </Text>
          ))}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => Share.share({ message: diagnostics.text() })}>
              <Text style={text.link}>Share log</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={diagnostics.clear}>
              <Text style={[text.link, { color: colors.muted }]}>Clear</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.input, padding: 12, gap: 4 },
  line: { color: colors.muted, fontSize: 11, lineHeight: 16, fontFamily: 'monospace' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
})
