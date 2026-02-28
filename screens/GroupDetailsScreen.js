import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

export default function GroupDetailsScreen({ route, navigation }) {
  const { groupId, groupName } = route.params;
  const [bills, setBills] = useState([]);
  const [members, setMembers] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [addMemberVisible, setAddMemberVisible] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);

  useFocusEffect(
    useCallback(() => {
      fetchGroupData();
      fetchBills();
    }, [])
  );

  const fetchGroupData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user.id);

    const { data: membersData } = await supabase
      .from('group_members')
      .select('user_id, role, users(name, email)')
      .eq('group_id', groupId);

    if (membersData) {
      setMembers(membersData);
      const currentMember = membersData.find(m => m.user_id === user.id);
      if (currentMember && currentMember.role === 'admin') {
        setIsAdmin(true);
      }
    }
  };

  const fetchBills = async () => {
  const { data, error } = await supabase
    .from('bills')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching bills:', error);
  } else {
    setBills(data || []);
  }
};


  const fetchAllUsers = async () => {
    const memberIds = members.map(m => m.user_id);
    
    const { data } = await supabase
      .from('users')
      .select('id, name, email')
      .not('id', 'in', `(${memberIds.join(',')})`);

    if (data) {
      setAllUsers(data);
    }
  };

  const handleOpenSettings = () => {
    setSettingsVisible(true);
  };

  const handleOpenAddMembers = () => {
    setSettingsVisible(false);
    fetchAllUsers();
    setAddMemberVisible(true);
  };

  const toggleMemberSelection = (user) => {
    const isSelected = selectedMembers.find(m => m.id === user.id);
    if (isSelected) {
      setSelectedMembers(selectedMembers.filter(m => m.id !== user.id));
    } else {
      setSelectedMembers([...selectedMembers, user]);
    }
  };

  const handleAddMembers = async () => {
    if (selectedMembers.length === 0) {
      Alert.alert('Error', 'Please select at least one member');
      return;
    }

    const newMembers = selectedMembers.map(member => ({
      group_id: groupId,
      user_id: member.id,
      role: 'member',
    }));

    const { error } = await supabase
      .from('group_members')
      .insert(newMembers);

    if (error) {
      Alert.alert('Error', 'Failed to add members');
    } else {
      Alert.alert('Success', 'Members added successfully');
      setAddMemberVisible(false);
      setSelectedMembers([]);
      fetchGroupData();
    }
  };

  const handleRemoveMember = (memberId, memberName) => {
    Alert.alert(
      'Remove Member',
      `Remove ${memberName} from this group?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('group_members')
              .delete()
              .eq('group_id', groupId)
              .eq('user_id', memberId);

            if (error) {
              Alert.alert('Error', 'Failed to remove member');
            } else {
              Alert.alert('Success', 'Member removed');
              fetchGroupData();
            }
          }
        }
      ]
    );
  };

  const handleLeaveGroup = () => {
    Alert.alert(
      'Leave Group',
      'Are you sure you want to leave this group?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('group_members')
              .delete()
              .eq('group_id', groupId)
              .eq('user_id', currentUserId);

            if (error) {
              Alert.alert('Error', 'Failed to leave group');
            } else {
              navigation.goBack();
            }
          }
        }
      ]
    );
  };

  const handleAddBill = () => {
    navigation.navigate('AddBill', { groupId, groupName });
  };

  const handleBillPress = (bill) => {
    navigation.navigate('BillDetails', { billId: bill.id, groupId });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const filteredUsers = allUsers.filter(user =>
    user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {isAdmin && (
            <TouchableOpacity onPress={handleOpenSettings} style={styles.settingsButton}>
              <Text style={styles.settingsIcon}>⚙️</Text>
            </TouchableOpacity>
          )}
        </View>
        
        <View style={styles.headerCenter}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backButton}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{groupName}</Text>
        </View>

        <TouchableOpacity onPress={handleLeaveGroup} style={styles.leaveIconButton}>
          <Text style={styles.leaveIcon}>🚪</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {bills.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💸</Text>
            <Text style={styles.emptyText}>No bills yet</Text>
            <Text style={styles.emptySubtext}>Add a bill to start tracking expenses</Text>
          </View>
        ) : (
          <FlatList
            data={bills}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={styles.billCard}
                onPress={() => handleBillPress(item)}
              >
                <View style={styles.billHeader}>
                  <Text style={styles.billDate}>
                    {formatDate(item.created_at)} • {formatTime(item.created_at)}
                  </Text>
                </View>
                <View style={styles.billContent}>
                  <View style={styles.billIcon}>
                    <Text style={styles.billIconText}>₹</Text>
                  </View>
                  <View style={styles.billInfo}>
                    <Text style={styles.billTitle}>{item.description}</Text>
                    <Text style={styles.billAmount}>₹{item.amount}</Text>
                  </View>
                  <Text style={styles.arrow}>→</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      <TouchableOpacity style={styles.addBillButton} onPress={handleAddBill}>
        <Text style={styles.addBillText}>+ Add Bill</Text>
      </TouchableOpacity>

      {/* Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Group Settings</Text>
              <TouchableOpacity onPress={() => setSettingsVisible(false)}>
                <Text style={styles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.settingOption} onPress={handleOpenAddMembers}>
              <Text style={styles.settingIcon}>👥</Text>
              <Text style={styles.settingText}>Add Members</Text>
            </TouchableOpacity>

            <View style={styles.membersSection}>
              <Text style={styles.sectionTitle}>Members ({members.length})</Text>
              <FlatList
                data={members}
                keyExtractor={(item) => item.user_id}
                renderItem={({ item }) => {
                  const isCurrentUser = item.user_id === currentUserId;
                  return (
                    <View style={styles.memberRow}>
                      <View style={styles.memberIconSmall}>
                        <Text style={styles.memberIconTextSmall}>
                          {item.users.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.memberInfoSmall}>
                        <Text style={styles.memberNameSmall}>
                          {item.users.name} {isCurrentUser && '(You)'}
                        </Text>
                        {item.role === 'admin' && (
                          <Text style={styles.hostBadge}>Host</Text>
                        )}
                      </View>
                      {!isCurrentUser && (
                        <TouchableOpacity
                          onPress={() => handleRemoveMember(item.user_id, item.users.name)}
                        >
                          <Text style={styles.removeIcon}>🗑️</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Members Modal */}
      <Modal
        visible={addMemberVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setAddMemberVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Members</Text>
              <TouchableOpacity onPress={() => setAddMemberVisible(false)}>
                <Text style={styles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder="Search by name or email"
              placeholderTextColor="#999"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            {selectedMembers.length > 0 && (
              <View style={styles.selectedContainer}>
                <Text style={styles.selectedLabel}>Selected ({selectedMembers.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {selectedMembers.map(member => (
                    <View key={member.id} style={styles.selectedChip}>
                      <Text style={styles.selectedChipText}>{member.name}</Text>
                      <TouchableOpacity onPress={() => toggleMemberSelection(member)}>
                        <Text style={styles.chipRemove}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            <FlatList
              data={filteredUsers}
              keyExtractor={(item) => item.id}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No users found</Text>
              }
              renderItem={({ item }) => {
                const isSelected = selectedMembers.find(m => m.id === item.id);
                return (
                  <TouchableOpacity
                    style={[styles.userRow, isSelected && styles.userRowSelected]}
                    onPress={() => toggleMemberSelection(item)}
                  >
                    <View style={styles.memberIconSmall}>
                      <Text style={styles.memberIconTextSmall}>
                        {item.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.memberInfoSmall}>
                      <Text style={styles.memberNameSmall}>{item.name}</Text>
                      <Text style={styles.memberEmailSmall}>{item.email}</Text>
                    </View>
                    <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            <TouchableOpacity style={styles.addButton} onPress={handleAddMembers}>
              <Text style={styles.addButtonText}>Add Selected Members</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    width: 40,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: {
    color: 'white',
    fontSize: 24,
    marginRight: 12,
  },
  headerTitle: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  settingsButton: {
    padding: 5,
  },
  settingsIcon: {
    fontSize: 24,
  },
  leaveIconButton: {
    padding: 5,
  },
  leaveIcon: {
    fontSize: 24,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
  },
  billCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  billHeader: {
    marginBottom: 12,
  },
  billDate: {
    fontSize: 12,
    color: '#999',
  },
  billContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billIcon: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  billIconText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  billInfo: {
    flex: 1,
  },
  billTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  billAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  arrow: {
    fontSize: 24,
    color: '#CCC',
  },
  addBillButton: {
    backgroundColor: '#4CAF50',
    margin: 20,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  addBillText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    fontSize: 24,
    color: '#666',
  },
  settingOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  settingIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  settingText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  membersSection: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  memberIconSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  memberIconTextSmall: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  memberInfoSmall: {
    flex: 1,
  },
  memberNameSmall: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  memberEmailSmall: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  hostBadge: {
    fontSize: 12,
    color: '#FFD700',
    fontWeight: 'bold',
    marginTop: 2,
  },
  removeIcon: {
    fontSize: 20,
  },
  searchInput: {
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderRadius: 12,
    fontSize: 16,
    color: '#333',
    marginBottom: 16,
  },
  selectedContainer: {
    marginBottom: 16,
  },
  selectedLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginRight: 8,
  },
  selectedChipText: {
    color: 'white',
    fontSize: 14,
    marginRight: 8,
  },
  chipRemove: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#F9F9F9',
  },
  userRowSelected: {
    backgroundColor: '#E8F5E9',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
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
    fontSize: 16,
    fontWeight: 'bold',
  },
  addButton: {
    backgroundColor: '#4CAF50',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  addButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
