import { StyleSheet, Text, View } from 'react-native';

export function StatusPill({ tone = 'neutral', text }) {
  const bg =
    tone === 'success'
      ? '#DCFCE7'
      : tone === 'danger'
        ? '#FEE2E2'
        : tone === 'warning'
          ? '#FEF3C7'
          : '#E5E7EB';

  const color =
    tone === 'success'
      ? '#166534'
      : tone === 'danger'
        ? '#991B1B'
        : tone === 'warning'
          ? '#92400E'
          : '#1F2937';

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
