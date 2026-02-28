import React, { useState, useEffect } from 'react';
import { Alert } from 'react-native'; // Add Alert to imports on line 2

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function BillDetailsScreen({ route, navigation }) {
  const { billId, groupId } = route.params;
  const [bill, setBill] = useState(null);
  const [splits, setSplits] = useState([]);
  const [items, setItems] = useState([]);
  const [currentUserId, setCurrentUserId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [payer, setPayer] = useState(null); // Person who paid the bill

  useEffect(() => {
    getCurrentUser();
    fetchBillDetails();

    // Realtime listener — auto-refreshes when any split on this bill changes
    const channel = supabase
      .channel(`bill_splits_${billId}`)
      .on(
        'postgres_changes',
        {
          event:  'UPDATE',
          schema: 'public',
          table:  'bill_splits',
          filter: `bill_id=eq.${billId}`,
        },
        (payload) => {
          console.log('🔄 Split updated via realtime:', payload);
          fetchBillDetails(); // Re-fetch to show new paid status
        }
      )
      .subscribe();

    // Cleanup on screen unmount
    return () => {
      supabase.removeChannel(channel);
    };
  }, [billId]);


  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user.id);
  };

  const fetchBillDetails = async () => {
    // Fetch bill
    const { data: billData } = await supabase
      .from('bills')
      .select('*, users(name, upi_id)')
      .eq('id', billId)
      .single();

    if (billData) {
      setBill(billData);
      setPayer(billData.users); // The person who created the bill is the payer
    }

    // Fetch splits with user details
    const { data: splitsData } = await supabase
      .from('bill_splits')
      .select('*, users(id, name, email, upi_id)')
      .eq('bill_id', billId);

    if (splitsData) {
      setSplits(splitsData);
    }

    // Fetch items
    const { data: itemsData } = await supabase
      .from('bill_items')
      .select('*')
      .eq('bill_id', billId);

    if (itemsData) {
      setItems(itemsData);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchBillDetails();
    setRefreshing(false);
  };

  const handlePayNow = (split) => {
    // Check if payer has UPI ID
    if (!payer.upi_id) {
      Alert.alert(
        'UPI Not Setup',
        `${payer.name} hasn't set up their UPI ID yet. Please ask them to complete their profile setup.`
      );
      return;
    }

    // Navigate to PaymentScreen
    navigation.navigate('Payment', {
    billId: billId,
    receiverId: bill.created_by,
    amount: split.amount,
    receiverName: payer.name,
    receiverUPI: payer.upi_id,
    splitId: split.id,  // Add this line
  });
};

  const getStatusBadge = (split) => {
  if (!split.paid) {
    return { text: 'Pending', color: '#FF9800', bg: '#FFF3E0' };
  }
  if (split.payment_method === 'upi_sms_verified') {
    return { text: 'Paid ✓', color: '#398e3c', bg: '#E8F5E9' };
  }
  return { text: 'Paid ✓', color: '#398e3c', bg: '#E8F5E9' };
};

  if (!bill) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bill Details</Text>
      </View>

      <View style={styles.content}>
        {/* Bill Summary Card */}
        <View style={styles.billCard}>
          <Text style={styles.billDescription}>{bill.description}</Text>
          <Text style={styles.billAmount}>₹{bill.total_amount.toFixed(2)}</Text>
          <Text style={styles.billCreator}>Paid by {payer?.name}</Text>
          <Text style={styles.billDate}>
            {new Date(bill.created_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>

        {/* Items Section (if any) */}
        {items.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Items</Text>
            {items.map((item, index) => (
              <View key={index} style={styles.itemRow}>
                <Text style={styles.itemName}>{item.item_name}</Text>
                <Text style={styles.itemPrice}>₹{item.item_price.toFixed(2)}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Payment Status Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Payment Status ({splits.length} members)</Text>
          
          {splits.map((split) => {
            const statusBadge = getStatusBadge(split);
            const isCurrentUser = split.user_id === currentUserId;
            const isPending = !split.paid;

            return (
              <View key={split.id} style={styles.splitRow}>
                <View style={styles.memberIconSmall}>
                  <Text style={styles.memberIconText}>
                    {split.users.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                
                <View style={styles.splitInfo}>
                  <Text style={styles.splitName}>
                    {split.users.name} {isCurrentUser && '(You)'}
                  </Text>
                  <Text style={styles.splitEmail}>{split.users.email}</Text>
                  
                  {/* Status Badge */}
                  <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                    <Text style={[styles.statusText, { color: statusBadge.color }]}>
                      {statusBadge.text}
                    </Text>
                  </View>
                </View>

                <View style={styles.splitRight}>
                  <Text style={styles.splitAmount}>₹{split.amount.toFixed(2)}</Text>
                  
                  {/* Pay Now Button - only show for current user if pending */}
                  {isCurrentUser && isPending && split.user_id !== bill.created_by && (
                    <TouchableOpacity
                      style={styles.payButton}
                      onPress={() => handlePayNow(split)}
                    >
                      <Text style={styles.payButtonText}>Pay Now</Text>
                    </TouchableOpacity>
                  )}

                  {/* View Payment Button - show for payer to see payment details */}
                  {bill.created_by === currentUserId && isPending && split.user_id !== bill.created_by && (
                    <TouchableOpacity
                      style={styles.viewPaymentButton}
                      onPress={() => handlePayNow(split)}
                    >
                      <Text style={styles.viewPaymentButtonText}>Payment Link</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {/* Payment Instructions */}
        <View style={styles.infoCard}>
          <Text style={styles.infoIcon}>ℹ️</Text>
          <Text style={styles.infoText}>
            {bill.created_by === currentUserId
              ? "Members can click 'Pay Now' to see payment QR codes and links. You'll be notified when payments are received."
              : "Click 'Pay Now' to see QR code and payment options to pay your share."}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  header: {
    backgroundColor: '#4CAF50',
    padding: 20,
    paddingTop: 50,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    color: 'white',
    fontSize: 16,
    marginRight: 20,
  },
  headerTitle: {
    color: 'white',
    fontSize: 22,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  billCard: {
    backgroundColor: '#4CAF50',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    alignItems: 'center',
  },
  billDescription: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 8,
  },
  billAmount: {
    fontSize: 36,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 12,
  },
  billCreator: {
    fontSize: 14,
    color: '#E8F5E9',
    marginBottom: 4,
  },
  billDate: {
    fontSize: 12,
    color: '#E8F5E9',
  },
  section: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  itemName: {
    fontSize: 16,
    color: '#333',
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  memberIconSmall: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  memberIconText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  splitInfo: {
    flex: 1,
  },
  splitName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  splitEmail: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  splitRight: {
    alignItems: 'flex-end',
  },
  splitAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  payButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  payButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  viewPaymentButton: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  viewPaymentButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    padding: 16,
    borderRadius: 12,
    marginTop: 10,
  },
  infoIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#1976D2',
    lineHeight: 20,
  },
});
