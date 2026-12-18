import { guard } from '../components/ui/ScreenErrorBoundary';
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LandingScreen from '../screens/auth/LandingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import OnboardingScreen from '../screens/auth/OnboardingScreen';

const Stack = createNativeStackNavigator();

export default function AuthStack() {
  return (
    <Stack.Navigator
      initialRouteName="Landing"
      screenOptions={{
        headerShown: false,                       
        animation: 'slide_from_right',
        animationDuration: 220,
        freezeOnBlur: true,
        contentStyle: { backgroundColor: '#0C0C0F' },
      }}
    >
      <Stack.Screen name="Landing" component={guard(LandingScreen)} />
      <Stack.Screen name="Login" component={guard(LoginScreen)} />
      <Stack.Screen name="Register" component={guard(RegisterScreen)} />
      <Stack.Screen name="Onboarding" component={guard(OnboardingScreen)} />
    </Stack.Navigator>
  );
}
