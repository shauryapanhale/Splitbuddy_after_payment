import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function SelectMembersScreen({ route, navigation }) {
  const { groupId, groupName, splitType, billData, items, cgst, sgst, service_tax, packing_charge, delivery_fee, discount, total } = route.params;
  
  const [members, setMembers] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState('');

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user.id);

    const { data: membersData } = await supabase
      .from('group_members')
      .select('user_id, users(id, name, email, upi_id)')
      .eq('group_id', groupId);

    if (membersData) {
      const formattedMembers = membersData.map((m) => ({
        id: m.users.id,
        name: m.users.name,
        email: m.users.email,
        upi_id: m.users.upi_id,
      }));
      setMembers(formattedMembers);
    }
  };

  const toggleMemberSelection = (member) => {
    const isSelected = selectedMembers.find((m) => m.id === member.id);
    if (isSelected) {
      setSelectedMembers(selectedMembers.filter((m) => m.id !== member.id));
    } else {
      setSelectedMembers([...selectedMembers, member]);
    }
  };

  const handleContinue = async () => {
    if (selectedMembers.length === 0) {
      Alert.alert('Error', 'Please select at least one member');
      return;
    }

    // Check if splitType is 'equal' - handle differently
    if (splitType === 'equal') {
      await handleEqualSplit();
    } else {
      // For custom split, navigate to MatchItems
      navigation.navigate('MatchItems', {
        groupId,
        groupName,
        splitType,
        items,
        cgst,
        sgst,
        service_tax,
        packing_charge,
        delivery_fee,
        discount,
        total,
        selectedMembers,
      });
    }
  };

  const handleEqualSplit = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      // Calculate amount per person
      const totalAmount = billData.total;
      const amountPerPerson = totalAmount / selectedMembers.length;

      // Create the bill
      const { data: billRecord, error: billError } = await supabase
        .from('bills')
        .insert({
          group_id: groupId,
          created_by: user.id,
          description: billData.description,
          total_amount: totalAmount,
          split_type: 'equal',
        })
        .select()
        .single();

      if (billError) throw billError;

      // Create bill splits for each selected member
      const splits = selectedMembers.map((member) => ({
        bill_id: billRecord.id,
        user_id: member.id,
        amount: parseFloat(amountPerPerson.toFixed(2)),
        paid: member.id === user.id ? true : false, // ✅ Use 'paid' boolean
      }));

      const { error: splitsError } = await supabase
        .from('bill_splits')
        .insert(splits);

      if (splitsError) throw splitsError;

      Alert.alert('Success', 'Bill created successfully!', [
        {
          text: 'OK',
          onPress: () => {
            // Navigate to BillDetails to show payment options
            navigation.navigate('BillDetails', {
              billId: billRecord.id,
              groupId: groupId,
            });
          },
        },
      ]);
    } catch (error) {
      console.error('Error creating equal split bill:', error);
      Alert.alert('Error', 'Failed to create bill: ' + error.message);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Members</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>Who's splitting this bill?</Text>
        <Text style={styles.subtitle}>
          {splitType === 'equal' 
            ? `₹${billData?.total?.toFixed(2)} will be divided equally`
            : 'Select members to assign items'}
        </Text>

        <FlatList
          data={members}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const isSelected = selectedMembers.find((m) => m.id === item.id);
            return (
              <TouchableOpacity
                style={[styles.memberRow, isSelected && styles.memberRowSelected]}
                onPress={() => toggleMemberSelection(item)}
              >
                <View style={styles.memberIcon}>
                  <Text style={styles.memberIconText}>
                    {item.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{item.name}</Text>
                  <Text style={styles.memberEmail}>{item.email}</Text>
                  {splitType === 'equal' && isSelected && (
                    <Text style={styles.shareAmount}>
                      Share: ₹{(billData.total / (selectedMembers.length || 1)).toFixed(2)}
                    </Text>
                  )}
                </View>
                <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                  {isSelected && <Text style={styles.checkmark}>✓</Text>}
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No members in this group</Text>
          }
        />
      </View>

      {selectedMembers.length > 0 && (
        <View style={styles.footer}>
          <Text style={styles.selectedText}>
            {selectedMembers.length} member{selectedMembers.length > 1 ? 's' : ''} selected
          </Text>
          <TouchableOpacity style={styles.continueButton} onPress={handleContinue}>
            <Text style={styles.continueButtonText}>
              {splitType === 'equal' ? 'Create Bill →' : 'Continue →'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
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
    fontWeight: '600',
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
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  memberRowSelected: {
    borderColor: '#4CAF50',
    backgroundColor: '#E8F5E9',
  },
  memberIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  memberIconText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  memberEmail: {
    fontSize: 14,
    color: '#666',
  },
  shareAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4CAF50',
    marginTop: 4,
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#CCC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  checkmark: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 16,
    marginTop: 40,
  },
  footer: {
    backgroundColor: 'white',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  selectedText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
    textAlign: 'center',
  },
  continueButton: {
    backgroundColor: '#4CAF50',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  continueButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
