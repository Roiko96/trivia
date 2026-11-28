// רטט עדין. בדפדפן (בדיקות) לא עושה כלום, ואף פעם לא מפיל את המשחק.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS === 'ios' || Platform.OS === 'android';
const safe = (f: () => Promise<unknown>) => { if (on) f().catch(() => {}); };

export const tap = () => safe(() => Haptics.selectionAsync());
export const light = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const thud = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
export const success = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const warn = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
