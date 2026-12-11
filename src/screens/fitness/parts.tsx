import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/AppContext';
import { loadPhotoData } from '../../services/photos';
import { RADII } from '../../theme';

/** Lazily loads one stored photo (base64 in AsyncStorage) for a thumbnail. */
export const PhotoThumb: React.FC<{ id: string; width?: number; height?: number }> = ({ id, width = 84, height = 112 }) => {
  const p = useTheme();
  const [data, setData] = useState<string | null | undefined>(undefined);
  useEffect(() => { let alive = true; void loadPhotoData(id).then((d) => { if (alive) setData(d); }).catch(() => { if (alive) setData(null); }); return () => { alive = false; }; }, [id]);
  return (
    <View style={[styles.thumb, { width, height, backgroundColor: p.inputBackground, borderColor: p.border }]}>
      {data ? <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={{ width, height }} resizeMode="cover" /> : <Text style={[styles.ph, { color: p.textMuted }]}>{data === undefined ? '…' : 'missing'}</Text>}
    </View>
  );
};

export const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const p = useTheme();
  return <Text style={{ color: p.textSecondary, fontSize: 13, lineHeight: 19 }}>{children}</Text>;
};
export const Row: React.FC<{ children: React.ReactNode; gap?: number }> = ({ children, gap = 10 }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap }}>{children}</View>;

const styles = StyleSheet.create({
  thumb: { borderRadius: RADII.sm, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ph: { fontSize: 11 },
});
