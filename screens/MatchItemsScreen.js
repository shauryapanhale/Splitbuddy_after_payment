import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function MatchItemsScreen({ route, navigation }) {
  const {
  groupId,
  groupName,
  splitType,
  items,
  cgst           = 0,
  sgst           = 0,
  igst           = 0,
  vat            = 0,
  service_tax    = 0,
  service_charge = 0,
  discount       = 0,
  packing_charge = 0,
  delivery_fee   = 0,
  round_off      = 0,
  other_charges  = 0,
  total
} = route.params;

  
  const [members, setMembers] = useState([]);
  const [itemAssignments, setItemAssignments] = useState({});
  const [loading, setLoading] = useState(true);
  const [expandedItem, setExpandedItem] = useState(null);

  useEffect(() => {
    fetchMembers();
    initializeAssignments();
  }, []);

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('group_members')
        .select(`
          user_id,
          users (
            id,
            name,
            email
          )
        `)
        .eq('group_id', groupId);

      if (error) throw error;

      const membersList = data.map((m) => ({
        id: m.users.id,
        name: m.users.name,
        email: m.users.email,
      }));

      setMembers(membersList);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching members:', error);
      Alert.alert('Error', 'Failed to load group members');
    }
  };

  const initializeAssignments = () => {
    const assignments = {};
    items.forEach((item) => {
      assignments[item.id] = [];
    });
    setItemAssignments(assignments);
  };

  const toggleMemberForItem = (itemId, memberId) => {
    setItemAssignments((prev) => {
      const currentAssignments = prev[itemId] || [];
      const isAssigned = currentAssignments.includes(memberId);

      return {
        ...prev,
        [itemId]: isAssigned
          ? currentAssignments.filter((id) => id !== memberId)
          : [...currentAssignments, memberId],
      };
    });
  };

  const selectAllMembers = (itemId) => {
    setItemAssignments((prev) => ({
      ...prev,
      [itemId]: members.map(m => m.id),
    }));
  };

  const clearAllMembers = (itemId) => {
    setItemAssignments((prev) => ({
      ...prev,
      [itemId]: [],
    }));
  };

  const calculateSplit = () => {
  const memberTotals = {};
  members.forEach((member) => { memberTotals[member.id] = 0; });

  const itemsTotal = items.reduce((sum, item) => sum + item.price, 0);

  // Issue 5: Only items are split by assignment — taxes are proportional
  items.forEach((item) => {
    const assignedMembers = itemAssignments[item.id] || [];
    if (assignedMembers.length > 0) {
      const perPersonCost = item.price / assignedMembers.length;
      assignedMembers.forEach((memberId) => {
        memberTotals[memberId] += perPersonCost;
      });
    }
  });

  // Each member's share of items (used to split taxes proportionally)
  const originalShares = {};
  Object.keys(memberTotals).forEach((memberId) => {
    originalShares[memberId] = itemsTotal > 0 ? memberTotals[memberId] / itemsTotal : 0;
  });

  // All charges split proportionally (not by assignment)
  const totalCharges =
    parseFloat(cgst) + parseFloat(sgst) + parseFloat(igst) + parseFloat(vat) +
    parseFloat(service_tax) + parseFloat(service_charge) +
    parseFloat(packing_charge) + parseFloat(delivery_fee) +
    parseFloat(other_charges) + parseFloat(round_off);

  const totalDiscount = parseFloat(discount);

  Object.keys(memberTotals).forEach((memberId) => {
    const share = originalShares[memberId];
    memberTotals[memberId] += totalCharges * share;
    memberTotals[memberId] -= totalDiscount * share;
  });

  return memberTotals;
};


  const handleSubmit = async () => {
    const unassignedItems = items.filter(
      (item) => !itemAssignments[item.id] || itemAssignments[item.id].length === 0
    );

    if (unassignedItems.length > 0) {
      Alert.alert(
        'Incomplete Assignment',
        `Please assign all items to at least one member.\n\nUnassigned: ${unassignedItems.map((i) => i.name).join(', ')}`,
        [{ text: 'OK' }]
      );
      return;
    }

    const memberTotals = calculateSplit();

    // Save bill to Supabase
    try {
      setLoading(true);
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      // Create bill record
      const { data: billData, error: billError } = await supabase
        .from('bills')
        .insert({
          group_id: groupId,
          created_by: user.id,
          total_amount: total,
          cgst: cgst || 0,
          sgst: sgst || 0,
          status: 'pending',
          split_type: splitType || 'custom',
          created_at: new Date(),
        })
        .select()
        .single();

      if (billError) throw billError;

      const billId = billData.id;

      // Insert bill items
      const billItems = items.map((item) => ({
        bill_id: billId,
        item_name: item.name,
        item_price: item.price,
      }));

      const { error: itemsError } = await supabase
        .from('bill_items')
        .insert(billItems);

      if (itemsError) throw itemsError;

      // Calculate and insert bill splits
      const memberTotals = calculateSplit();
      const splits = [];
      
      Object.entries(memberTotals).forEach(([memberId, amount]) => {
        if (amount > 0) {
          splits.push({
            bill_id: billId,
            user_id: memberId,
            amount: Math.round(amount * 100) / 100, // Round to 2 decimals
            paid: false,
          });
        }
      });

      if (splits.length > 0) {
        const { error: splitsError } = await supabase
          .from('bill_splits')
          .insert(splits);

        if (splitsError) throw splitsError;
      }

      Alert.alert('Success', 'Bill saved successfully!', [
        {
          text: 'OK',
          onPress: () => {
            setLoading(false);
            navigation.navigate('GroupDetails', {
              groupId,
              groupName,
              billId,
            });
          },
        },
      ]);
    } catch (error) {
      setLoading(false);
      console.error('Error saving bill:', error);
      Alert.alert('Error', 'Failed to save bill. Please try again.');
    }
  };

  const memberTotals = calculateSplit();

  const getProgressPercentage = () => {
    const assignedCount = items.filter(
      (item) => itemAssignments[item.id]?.length > 0
    ).length;
    return (assignedCount / items.length) * 100;
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Loading...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Who Ate What?</Text>
          <Text style={styles.headerSubtitle}>{groupName}</Text>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressText}>
            {items.filter(item => itemAssignments[item.id]?.length > 0).length} / {items.length} items assigned
          </Text>
          <Text style={styles.progressPercentage}>{Math.round(getProgressPercentage())}%</Text>
        </View>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${getProgressPercentage()}%` }]} />
        </View>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.instructionCard}>
            <Text style={styles.instructionEmoji}>🍽️</Text>
            <Text style={styles.instructionText}>
              Tap members who consumed each item. Costs split equally among selected members.
            </Text>
          </View>

          {/* Bill Summary — shows ALL taxes + grand total */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>📄 Bill Summary</Text>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Items Total:</Text>
              <Text style={styles.summaryValue}>₹{items.reduce((sum, item) => sum + item.price, 0).toFixed(2)}</Text>
            </View>

            {cgst > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>CGST:</Text>
                <Text style={styles.summaryValue}>₹{cgst.toFixed(2)}</Text>
              </View>
            )}
            {sgst > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>SGST:</Text>
                <Text style={styles.summaryValue}>₹{sgst.toFixed(2)}</Text>
              </View>
            )}
            {igst > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>IGST:</Text>
                <Text style={styles.summaryValue}>₹{igst.toFixed(2)}</Text>
              </View>
            )}
            {vat > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>VAT:</Text>
                <Text style={styles.summaryValue}>₹{vat.toFixed(2)}</Text>
              </View>
            )}
            {service_tax > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Service Tax:</Text>
                <Text style={styles.summaryValue}>₹{service_tax.toFixed(2)}</Text>
              </View>
            )}
            {service_charge > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Service Charge:</Text>
                <Text style={styles.summaryValue}>₹{service_charge.toFixed(2)}</Text>
              </View>
            )}
            {packing_charge > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Packing Charge:</Text>
                <Text style={styles.summaryValue}>₹{packing_charge.toFixed(2)}</Text>
              </View>
            )}
            {delivery_fee > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Delivery Fee:</Text>
                <Text style={styles.summaryValue}>₹{delivery_fee.toFixed(2)}</Text>
              </View>
            )}
            {other_charges > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Other Charges:</Text>
                <Text style={styles.summaryValue}>₹{other_charges.toFixed(2)}</Text>
              </View>
            )}
            {round_off !== 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Round Off:</Text>
                <Text style={styles.summaryValue}>{round_off > 0 ? '+' : ''}₹{round_off.toFixed(2)}</Text>
              </View>
            )}
            {discount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Discount:</Text>
                <Text style={[styles.summaryValue, { color: '#E53935' }]}>-₹{discount.toFixed(2)}</Text>
              </View>
            )}

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryTotalLabel}>Grand Total:</Text>
              <Text style={styles.summaryTotalAmount}>₹{total.toFixed(2)}</Text>
            </View>
          </View>

          {/* Items List */}
          {items.map((item, index) => {
            const assignedCount = itemAssignments[item.id]?.length || 0;
            const isExpanded = expandedItem === item.id;
            const perPersonCost = assignedCount > 0 ? item.price / assignedCount : 0;

            return (
              <View key={item.id} style={styles.itemCard}>
                <TouchableOpacity
                  style={styles.itemHeader}
                  onPress={() => setExpandedItem(isExpanded ? null : item.id)}
                >
                  <View style={styles.itemHeaderLeft}>
                    <View style={styles.itemNumber}>
                      <Text style={styles.itemNumberText}>{index + 1}</Text>
                    </View>
                    <View style={styles.itemInfo}>
                      {/* FIX 1: Clean name — qty only shown if > 1 */}
                      <Text style={styles.itemName}>
                        {item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ''}
                      </Text>
                      {assignedCount > 0 && (
                        <Text style={styles.itemSubtext}>
                          {assignedCount} {assignedCount === 1 ? 'person' : 'people'} • ₹{perPersonCost.toFixed(2)}/person
                        </Text>
                      )}
                    </View>
                  </View>
                  <View style={styles.itemHeaderRight}>
                    <Text style={styles.itemPrice}>₹{item.price.toFixed(2)}</Text>
                    <Text style={styles.expandIcon}>{isExpanded ? '▼' : '▶'}</Text>
                  </View>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.expandedContent}>
                    {/* Quick Actions */}
                    <View style={styles.quickActions}>
                      <TouchableOpacity
                        style={styles.quickActionButton}
                        onPress={() => selectAllMembers(item.id)}
                      >
                        <Text style={styles.quickActionText}>✓ All</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.quickActionButton, styles.clearButton]}
                        onPress={() => clearAllMembers(item.id)}
                      >
                        <Text style={styles.quickActionTextClear}>✕ Clear</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Member Selection Grid */}
                    <View style={styles.membersGrid}>
                      {members.map((member) => {
                        const isSelected = itemAssignments[item.id]?.includes(member.id);
                        return (
                          <TouchableOpacity
                            key={member.id}
                            style={[
                              styles.memberCard,
                              isSelected && styles.memberCardSelected,
                            ]}
                            onPress={() => toggleMemberForItem(item.id, member.id)}
                          >
                            <View style={[
                              styles.memberAvatar,
                              isSelected && styles.memberAvatarSelected
                            ]}>
                              <Text style={[
                                styles.memberAvatarText,
                                isSelected && styles.memberAvatarTextSelected
                              ]}>
                                {member.name.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                            <Text style={[
                              styles.memberName,
                              isSelected && styles.memberNameSelected
                            ]} numberOfLines={1}>
                              {member.name}
                            </Text>
                            {isSelected && (
                              <View style={styles.checkmark}>
                                <Text style={styles.checkmarkText}>✓</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* Member Summary / Payment Preview */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>💰 Payment Preview</Text>
            {members.map((member) => {
              const amount = memberTotals[member.id] || 0;
              if (amount === 0) return null;
              return (
                <View key={member.id} style={styles.summaryRow}>
                  <View style={styles.summaryLeft}>
                    <View style={styles.summaryAvatar}>
                      <Text style={styles.summaryAvatarText}>
                        {member.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.summaryName}>{member.name}</Text>
                  </View>
                  <Text style={styles.summaryAmount}>₹{amount.toFixed(2)}</Text>
                </View>
              );
            })}
            <View style={styles.summaryDivider} />
            <View style={styles.summaryTotal}>
              <Text style={styles.summaryTotalLabel}>Grand Total</Text>
              <Text style={styles.summaryTotalAmount}>₹{total.toFixed(2)}</Text>
            </View>
          </View>

          <View style={{ height: 100 }} />
        </View>
      </ScrollView>

      {/* Fixed Bottom Button */}
      <View style={styles.bottomContainer}>
        <TouchableOpacity
          style={[
            styles.submitButton,
            getProgressPercentage() < 100 && styles.submitButtonDisabled
          ]}
          onPress={handleSubmit}
          disabled={getProgressPercentage() < 100}
        >
          <Text style={styles.submitButtonText}>
            {getProgressPercentage() < 100 ? 'Assign All Items First' : 'Save Bill'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: '#4CAF50',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
  },
  backButton: {
    color: 'white',
    fontSize: 16,
    marginRight: 15,
    fontWeight: '600',
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    marginTop: 2,
  },
  progressContainer: {
    backgroundColor: 'white',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  progressPercentage: {
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: 'bold',
  },
  progressBar: {
    height: 8,
    backgroundColor: '#E0E0E0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4CAF50',
    borderRadius: 4,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  instructionCard: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  instructionEmoji: {
    fontSize: 28,
    marginRight: 12,
  },
  instructionText: {
    flex: 1,
    fontSize: 14,
    color: '#1565C0',
    lineHeight: 20,
  },
  itemCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    marginBottom: 12,
    elevation: 2,
    overflow: 'hidden',
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  itemHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  itemNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemNumberText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 2,
  },
  itemSubtext: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
  },
  itemHeaderRight: {
    alignItems: 'flex-end',
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 4,
  },
  expandIcon: {
    fontSize: 12,
    color: '#999',
  },
  expandedContent: {
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    padding: 16,
    backgroundColor: '#FAFAFA',
  },
  quickActions: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  quickActionButton: {
    flex: 1,
    backgroundColor: '#4CAF50',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  clearButton: {
    backgroundColor: '#FF5252',
  },
  quickActionText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 14,
  },
  quickActionTextClear: {
    color: 'white',
    fontWeight: '600',
    fontSize: 14,
  },
  membersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  memberCard: {
    width: '30%',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E0E0E0',
    position: 'relative',
  },
  memberCardSelected: {
    borderColor: '#4CAF50',
    backgroundColor: '#F1F8F4',
  },
  memberAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E0E0E0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  memberAvatarSelected: {
    backgroundColor: '#4CAF50',
  },
  memberAvatarText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#666',
  },
  memberAvatarTextSelected: {
    color: 'white',
  },
  memberName: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    fontWeight: '500',
  },
  memberNameSelected: {
    color: '#2E7D32',
    fontWeight: '600',
  },
  checkmark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmarkText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  summaryCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    elevation: 3,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  summaryAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  summaryAvatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1976D2',
  },
  summaryName: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  summaryAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 12,
  },
  summaryTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  summaryTotalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  summaryTotalAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  summaryCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  bottomContainer: {
    backgroundColor: 'white',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    elevation: 8,
  },
  submitButton: {
    backgroundColor: '#4CAF50',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 2,
  },
  submitButtonDisabled: {
    backgroundColor: '#BDBDBD',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
