import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef } from 'react';
import type { Routes } from '../../App';
import { post } from '../net/room';
import { useSolo } from '../soloStore';
import Play from './Play';

const noop = () => {};

// משחק יחיד: אותם מסכים כמו בחדר החי, והמנוע רץ על הטלפון.
export default function SoloGame({ navigation }: NativeStackScreenProps<Routes, 'SoloGame'>) {
  const solo = useSolo();
  const has = !!solo.state;
  const toSetup = useRef(false); // יציאה להגדרות ולא למסך הבית
  useEffect(() => { if (!has && !toSetup.current) navigation.popToTop(); }, [has, navigation]);
  // דיווח על טעות בשאלה נשלח לשרת גם ממשחק יחיד, אם יש אינטרנט
  const flag = useCallback(async (id: string) => { const r = await post('/api/qreport', { id, token: 'solo-app-0000000000' }); return r.ok ? null : String(r.data.error || 'הדיווח לא נשלח'); }, []);
  if (!solo.state) return null;
  return (
    <Play r={solo.state} offset={0} online act={solo.act} flag={flag} reaction={null} notice="" clearNotice={noop}
      onLeave={() => { solo.stop(); }}
      onSetup={() => { toSetup.current = true; navigation.replace('SoloSetup'); solo.stop(); }} />
  );
}
