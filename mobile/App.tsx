import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UpdateGate } from './src/ui/UpdateGate';
import { RoomProvider } from './src/roomStore';
import Guide from './src/screens/Guide';
import Home from './src/screens/Home';
import Room from './src/screens/Room';
import SoloGame from './src/screens/SoloGame';
import SoloSetup from './src/screens/SoloSetup';
import { SoloProvider } from './src/soloStore';

export type Routes = { Home: undefined; SoloSetup: undefined; SoloGame: undefined; Room: undefined; Guide: undefined };
const Stack = createNativeStackNavigator<Routes>();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: '#05050B', card: '#05050B', primary: '#0A84FF' } };

export default function App() {
  return (
    <GestureHandlerRootView style={s.fill}>
      <SafeAreaProvider>
        <UpdateGate url="https://trivia.roikodev.com/app-version.json" bg="#05050B" ink="#FFFFFF" mute="rgba(235,235,245,0.70)" accent="#0A84FF" onAccent="#FFFFFF">
        <SoloProvider>
          <RoomProvider>
            <NavigationContainer theme={theme}>
              <StatusBar style="light" />
              {/* החלקה אחורה מכל המסך (iOS). באמצע משחק היא כבויה כדי שלא יוצאים בטעות. */}
              <Stack.Navigator screenOptions={{ headerShown: false, fullScreenGestureEnabled: true, animation: 'default', contentStyle: { backgroundColor: '#05050B' } }}>
                <Stack.Screen name="Home" component={Home} />
                <Stack.Screen name="SoloSetup" component={SoloSetup} />
                <Stack.Screen name="SoloGame" component={SoloGame} options={{ gestureEnabled: false, animation: 'fade' }} />
                <Stack.Screen name="Room" component={Room} options={{ gestureEnabled: false, animation: 'fade' }} />
                <Stack.Screen name="Guide" component={Guide} options={{ presentation: 'modal' }} />
              </Stack.Navigator>
            </NavigationContainer>
          </RoomProvider>
        </SoloProvider>
        </UpdateGate>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({ fill: { flex: 1 } });
