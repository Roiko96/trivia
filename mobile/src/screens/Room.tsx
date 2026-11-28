import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { Routes } from '../../App';
import { useRoom } from '../roomStore';
import { C } from '../theme';
import { Button, Dock, Screen, Txt } from '../ui/base';
import Play from './Play';

// חדר חי: כל אחד מהטלפון שלו, מהאפליקציה או מהדפדפן.
export default function Room({ navigation }: NativeStackScreenProps<Routes, 'Room'>) {
  const room = useRoom();
  // החדר נסגר, או שיצאנו ממנו: חוזרים הביתה (ההודעה, אם יש, מוצגת שם)
  useEffect(() => { if (room.ready && !room.session) navigation.popToTop(); }, [room.ready, room.session, navigation]);

  if (!room.session || !room.state) {
    return (
      <Screen>
        <View style={s.load}>
          <ActivityIndicator size="large" color={C.blue} />
          <Txt testID="loading" style={s.loadTxt} accessibilityRole="header">מתחברים לחדר…</Txt>
        </View>
        <Dock><Button testID="load-leave" kind="ghost" title="ביטול" onPress={() => room.leave()} /></Dock>
      </Screen>
    );
  }
  return (
    <Play r={room.state} offset={room.offset} online={room.online} act={room.act} flag={room.flag} reaction={room.reaction}
      notice={room.notice} clearNotice={room.clearNotice} onLeave={() => room.leave()} />
  );
}

const s = StyleSheet.create({
  load: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  loadTxt: { fontSize: 20, fontWeight: '800' },
});
