// גיליון תחתון שעוקב אחרי האצבע, כמו ב-iOS.
// שלושה סוגים:
//   peek        – גיליון התור: אפשר להוריד אותו עד שנשארת רק הידית, ולהרים בחזרה. נצמד למצב הקרוב לפי מיקום ומהירות.
//   dismissible – נסגר בהחלקה מהירה או ארוכה למטה (הטבלה).
//   בלי שניהם   – נמתח כמו גומי וחוזר.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { light } from '../haptics';
import { C, PAD, R } from '../theme';
import { NATIVE } from './base';

export function Sheet({ open, onClose, dismissible = false, peek, children, testID }: {
  open: boolean; onClose?: () => void; dismissible?: boolean; peek?: number; children: React.ReactNode; testID?: string;
}) {
  const ins = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const y = useRef(new Animated.Value(H)).current;
  const [shown, setShown] = useState(open);
  const [kept, setKept] = useState<React.ReactNode>(children);
  const [low, setLow] = useState(0); // כמה הגיליון יורד במצב המונמך
  const [lowered, setLowered] = useState(false);
  const closing = useRef(false);
  const rest = useRef(0); // המצב שבו הגיליון נח: 0 פתוח, low מונמך
  const from = useRef(0);
  const lowRef = useRef(0);
  const bottomPad = Math.max(ins.bottom, 10) + 12;

  // בזמן שהגיליון יורד, משאירים את התוכן האחרון כדי שלא יתרוקן באמצע התנועה
  useEffect(() => { if (open) setKept(children); }, [open, children]);

  const settle = (to: number, velocity = 0) => {
    rest.current = to;
    setLowered(to > 0);
    Animated.spring(y, { toValue: to, velocity, useNativeDriver: NATIVE, damping: 24, stiffness: 250, mass: 0.9 }).start();
  };

  useEffect(() => {
    if (open) {
      closing.current = false;
      setShown(true);
      y.setValue(H);
      settle(0);
    } else if (shown && !closing.current) {
      Animated.timing(y, { toValue: H, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }).start(({ finished }) => { if (finished) setShown(false); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY([-8, 8])
    .failOffsetX([-28, 28])
    .onStart(() => {
      from.current = rest.current;
      y.stopAnimation((v) => { from.current = v; });
    })
    .onUpdate((e) => {
      const max = dismissible ? H : lowRef.current;
      let v = from.current + e.translationY;
      if (v < 0) v *= 0.18; // מעל המצב הפתוח: גומי
      else if (v > max) v = max + (v - max) * 0.3; // מתחת למצב המונמך: גומי
      y.setValue(v);
    })
    .onEnd((e) => {
      const at = from.current + e.translationY;
      const v = e.velocityY / 1000;
      if (dismissible) {
        if (e.translationY > 130 || e.velocityY > 950) {
          closing.current = true;
          Animated.timing(y, { toValue: H, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start(() => { setShown(false); onClose?.(); });
        } else settle(0, v);
        return;
      }
      const l = lowRef.current;
      if (!l) { settle(0, v); return; }
      const down = e.velocityY > 650 ? true : e.velocityY < -650 ? false : at > l / 2;
      if (down !== rest.current > 0) light();
      settle(down ? l : 0, v);
    });

  const toggle = () => { if (peek && lowRef.current) { light(); settle(rest.current > 0 ? 0 : lowRef.current); } };
  const tapGrab = Gesture.Tap().runOnJS(true).maxDistance(8).onEnd((_e, ok) => { if (ok) toggle(); });

  if (!shown) return null;
  const span = dismissible ? H * 0.6 : Math.max(low, 1);
  const veil = y.interpolate({ inputRange: [0, span], outputRange: [0.55, 0], extrapolate: 'clamp' });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View pointerEvents={lowered ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veil }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissible ? onClose : undefined} accessibilityLabel={dismissible ? 'סגירה' : undefined} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          testID={testID}
          onLayout={(e) => {
            if (!peek) return;
            const l = Math.max(0, Math.round(e.nativeEvent.layout.height - peek - bottomPad));
            if (l === lowRef.current) return;
            lowRef.current = l;
            setLow(l);
            if (rest.current > 0) settle(l); // התוכן השתנה בזמן שהגיליון מונמך
          }}
          style={[s.sheet, { paddingBottom: bottomPad, maxHeight: H - ins.top - 24, transform: [{ translateY: y }] }]}
        >
          {/* הידית: גרירה מזיזה את הגיליון, נגיעה קצרה מורידה או מרימה אותו */}
          <GestureDetector gesture={tapGrab}>
            <View
              testID={testID ? `${testID}-grab` : undefined}
              style={s.grabArea}
              accessible={!!peek}
              accessibilityRole={peek ? 'button' : undefined}
              accessibilityLabel={peek ? (lowered ? 'להרים את הקלף' : 'להוריד את הקלף') : undefined}
              accessibilityActions={peek ? [{ name: 'activate' }] : undefined}
              onAccessibilityAction={toggle}
            >
              <View style={s.grab} />
            </View>
          </GestureDetector>
          {open ? children : kept}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.card, borderTopLeftRadius: R.lg + 6, borderTopRightRadius: R.lg + 6, paddingHorizontal: PAD },
  grabArea: { alignItems: 'center', paddingTop: 9, paddingBottom: 12, marginHorizontal: -PAD },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.32)' },
});
