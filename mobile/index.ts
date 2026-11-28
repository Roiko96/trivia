import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';

// בדפדפן (בדיקות בלבד) מסמנים את הדף כעברית מימין לשמאל. בטלפון זה נקבע בהגדרות האפליקציה.
if (Platform.OS === 'web' && typeof document !== 'undefined') { document.documentElement.dir = 'rtl'; document.documentElement.lang = 'he'; }

registerRootComponent(App);
