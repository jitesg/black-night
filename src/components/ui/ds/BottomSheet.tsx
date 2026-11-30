/**
 * BottomSheet — kept for its callers (प्रारूप सूची 👁, FormatPreviewSheet); since audit step 7 it is only a thin wrapper
 * around the one app sheet `AppSheet` (design A: grip, title left + ✕, live nav-bar inset, keyboard aware).
 */
import React, { memo } from 'react';
import { Pressable, Text, useWindowDimensions } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { AppSheet } from '@/components/common/AppSheet';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Snap height — 'auto' uses content height (up to 85 %), number is the largest height in dp */
  snapHeight?: 'auto' | number;
  children: React.ReactNode;
}

export const BottomSheet = memo(function BottomSheet({
  visible, onClose, title, children, snapHeight = 'auto',
}: BottomSheetProps) {
  const { height: screenH } = useWindowDimensions();
  const ratio = typeof snapHeight === 'number' ? Math.min(0.9, snapHeight / Math.max(1, screenH)) : 0.85;
  return (
    <AppSheet visible={visible} onClose={onClose} title={title} maxHeightRatio={ratio} contentStyle={{ paddingHorizontal: 0, paddingTop: 4, paddingBottom: 8 }}>
      {children}
    </AppSheet>
  );
});

/** Convenience row item for BottomSheet action menus */
export const BottomSheetItem = memo(function BottomSheetItem({
  icon: Icon, label, onPress, destructive = false, disabled = false,
}: {
  icon?: React.ComponentType<{ size: number; color: string }>;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const color = disabled ? c.mutedForeground : destructive ? c.destructive : c.foreground;
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row', alignItems: 'center',
        gap: 14, paddingHorizontal: 20, paddingVertical: 14,
        opacity: disabled ? 0.5 : 1,
      }}
      className="active:opacity-60"
    >
      {Icon ? <Icon size={20} color={color} /> : null}
      <Text style={{ fontSize: 15, fontWeight: '500', color }}>{label}</Text>
    </Pressable>
  );
});
