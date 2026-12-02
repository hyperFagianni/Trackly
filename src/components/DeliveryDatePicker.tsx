import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../theme/theme';
import { addDays, parseDateKey, toDateKey } from '../utils/dates';

const DAYS_AHEAD = 30;

interface DeliveryDatePickerProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

interface DayOption {
  key: string;
  top: string;
  bottom: string;
}

function buildOption(date: Date, today: Date): DayOption {
  const key = toDateKey(date);
  const offset = Math.round((date.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  const weekday = date.toLocaleDateString('it-IT', { weekday: 'short' }).replace(/\./g, '');
  const month = date.toLocaleDateString('it-IT', { month: 'short' }).replace(/\./g, '');
  return {
    key,
    top: offset === 0 ? 'Oggi' : offset === 1 ? 'Domani' : weekday,
    bottom: `${date.getDate()} ${month}`,
  };
}

/**
 * Horizontal strip of the next 30 days plus "Nessuna" — a full calendar is
 * overkill for "when does my parcel arrive", and this needs no native date
 * picker module (works the same on iOS, Android and web).
 */
export function DeliveryDatePicker({ value, onChange }: DeliveryDatePickerProps) {
  const options = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const list = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => buildOption(addDays(today, i), today));
    // Editing a shipment whose expected day has already passed: keep it selectable.
    const selected = value ? parseDateKey(value) : null;
    if (selected && value && !list.some((option) => option.key === value)) {
      list.unshift(buildOption(selected, today));
    }
    return list;
  }, [value]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Pressable onPress={() => onChange(null)} style={[styles.chip, value === null && styles.chipSelected]}>
        <Text style={[styles.top, value === null && styles.textSelected]}>Nessuna</Text>
        <Text style={[styles.bottom, value === null && styles.textSelected]}>data</Text>
      </Pressable>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[styles.chip, selected && styles.chipSelected]}
            accessibilityLabel={`${option.top} ${option.bottom}`}
          >
            <Text style={[styles.top, selected && styles.textSelected]}>{option.top}</Text>
            <Text style={[styles.bottom, selected && styles.textSelected]}>{option.bottom}</Text>
          </Pressable>
        );
      })}
      <View style={styles.endSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  chip: {
    minWidth: 64,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.separator,
    backgroundColor: colors.white,
    alignItems: 'center',
    gap: 2,
  },
  chipSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  top: {
    ...typography.caption,
    color: colors.textPrimary,
    textTransform: 'capitalize',
  },
  bottom: {
    ...typography.small,
    color: colors.textSecondary,
  },
  textSelected: {
    color: colors.white,
  },
  endSpacer: {
    width: spacing.xs,
  },
});
