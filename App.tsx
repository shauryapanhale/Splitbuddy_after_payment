import React, { useEffect, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { supabase } from './lib/supabase';
import {
  requestSmsPermission,
  scanInboxForMissedPayments,
  startSmsListener,
} from './lib/smsPaymentVerifier';

import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import HomeScreen from './screens/HomeScreen';
import CreateGroupScreen from './screens/CreateGroupScreen';
import GroupDetailsScreen from './screens/GroupDetailsScreen';
import AddBillScreen from './screens/AddBillScreen';
import BillSplitTypeScreen from './screens/BillSplitTypeScreen';
import CaptureReceiptScreen from './screens/CaptureReceiptScreen';
import AddByAmountScreen from './screens/AddByAmountScreen';
import SelectMembersScreen from './screens/SelectMembersScreen';
import MatchItemsScreen from './screens/MatchItemsScreen';
import BillDetailsScreen from './screens/BillDetailsScreen';
import UPISetupScreen from './screens/UPISetupScreen';
import PaymentScreen from './screens/PaymentScreen';
import PaymentHistoryScreen from './screens/PaymentHistoryScreen';
import EqualSplitScreen from './screens/EqualSplitScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  const smsSubscriptionRef = useRef<any>(null);

  useEffect(() => {
    const initSmsVerification = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const hasPermission = await requestSmsPermission();
        if (!hasPermission) {
          console.log('📵 SMS permission denied — auto-verification disabled');
          return;
        }

        scanInboxForMissedPayments(user.id);
        smsSubscriptionRef.current = startSmsListener(user.id);

      } catch (err: unknown) {
        if (err instanceof Error) {
          console.error('SMS init error:', err.message);
        } else {
          console.error('SMS init error:', err);
        }
      }
    };

    initSmsVerification();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (smsSubscriptionRef.current) {
          smsSubscriptionRef.current.remove();
          smsSubscriptionRef.current = null;
        }

        if (event === 'SIGNED_IN' && session?.user) {
          const hasPermission = await requestSmsPermission();
          if (!hasPermission) return;

          scanInboxForMissedPayments(session.user.id);
          smsSubscriptionRef.current = startSmsListener(session.user.id);
        }
      }
    );

    return () => {
      if (smsSubscriptionRef.current) {
        smsSubscriptionRef.current.remove();
        smsSubscriptionRef.current = null;
      }
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
        <Stack.Screen name="UPISetup" component={UPISetupScreen} options={{ gestureEnabled: false }} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="CreateGroup" component={CreateGroupScreen} />
        <Stack.Screen name="GroupDetails" component={GroupDetailsScreen} />
        <Stack.Screen name="AddBill" component={AddBillScreen} />
        <Stack.Screen name="EqualSplit" component={EqualSplitScreen} options={{ headerShown: false }} />
        <Stack.Screen name="BillSplitType" component={BillSplitTypeScreen} />
        <Stack.Screen name="CaptureReceipt" component={CaptureReceiptScreen} />
        <Stack.Screen name="AddByAmount" component={AddByAmountScreen} />
        <Stack.Screen name="SelectMembers" component={SelectMembersScreen} />
        <Stack.Screen name="MatchItems" component={MatchItemsScreen} />
        <Stack.Screen name="BillDetails" component={BillDetailsScreen} />
        <Stack.Screen name="Payment" component={PaymentScreen} />
        <Stack.Screen name="PaymentHistory" component={PaymentHistoryScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
