import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';

export default function AddByAmountScreen({ route, navigation }) {
  const { groupId, groupName, splitType } = route.params;
  
  const [items, setItems] = useState([
    { id: '1', name: '', price: '' },
  ]);
  const [cgst, setCgst] = useState('');
  const [sgst, setSgst] = useState('');
  const [serviceTax, setServiceTax] = useState('');
  const [packingCharge, setPackingCharge] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [discount, setDiscount] = useState('');
  const [discountType, setDiscountType] = useState('amount'); // 'amount' or 'percentage'
  const [totalAmount, setTotalAmount] = useState('');

  const addItem = () => {
    setItems([
      ...items,
      { id: Date.now().toString(), name: '', price: '' },
    ]);
  };

  const removeItem = (id) => {
    if (items.length > 1) {
      setItems(items.filter((item) => item.id !== id));
    }
  };

  const updateItem = (id, field, value) => {
    setItems(
      items.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  const validateAndProceed = () => {
    // Filter out empty items
    const validItems = items.filter(
      (item) => item.name.trim() !== '' && item.price.trim() !== ''
    );

    if (validItems.length === 0) {
      Alert.alert('Error', 'Please add at least one item');
      return;
    }

    // Parse values
    const itemsTotal = validItems.reduce(
      (sum, item) => sum + parseFloat(item.price || 0),
      0
    );
    const cgstAmount = parseFloat(cgst || 0);
    const sgstAmount = parseFloat(sgst || 0);
    const serviceTaxAmount = parseFloat(serviceTax || 0);
    const packingChargeAmount = parseFloat(packingCharge || 0);
    const deliveryFeeAmount = parseFloat(deliveryFee || 0);
    
    // Calculate discount
    let discountAmount = 0;
    if (discount) {
      const discountValue = parseFloat(discount);
      if (discountType === 'percentage') {
        discountAmount = (itemsTotal * discountValue) / 100;
      } else {
        discountAmount = discountValue;
      }
    }
    
    const calculatedTotal = itemsTotal + cgstAmount + sgstAmount + serviceTaxAmount + packingChargeAmount + deliveryFeeAmount - discountAmount;
    const enteredTotal = parseFloat(totalAmount || 0);

    // Validation
    if (totalAmount && Math.abs(calculatedTotal - enteredTotal) > 0.01) {
      Alert.alert(
        'Amount Mismatch',
        `Calculated Total = ₹${calculatedTotal.toFixed(2)}\nBut you entered Total = ₹${enteredTotal.toFixed(2)}\n\nPlease correct the amounts.`,
        [{ text: 'OK' }]
      );
      return;
    }

    // Convert items to numbers
    const finalItems = validItems.map((item) => ({
      id: item.id,
      name: item.name.trim(),
      price: parseFloat(item.price),
    }));

    const finalTotal = totalAmount ? enteredTotal : calculatedTotal;

    // Navigate to MatchItems
    navigation.navigate('MatchItems', {
      groupId,
      groupName,
      splitType,
      items: finalItems,
      cgst: cgstAmount,
      sgst: sgstAmount,
      service_tax: serviceTaxAmount,
      packing_charge: packingChargeAmount,
      delivery_fee: deliveryFeeAmount,
      discount: discountAmount,
      total: finalTotal,
    });
  };

  const calculateTotal = () => {
    const itemsTotal = items.reduce(
      (sum, item) => sum + parseFloat(item.price || 0),
      0
    );
    const cgstAmount = parseFloat(cgst || 0);
    const sgstAmount = parseFloat(sgst || 0);
    const serviceTaxAmount = parseFloat(serviceTax || 0);
    const packingChargeAmount = parseFloat(packingCharge || 0);
    const deliveryFeeAmount = parseFloat(deliveryFee || 0);
    
    // Calculate discount
    let discountAmount = 0;
    if (discount) {
      const discountValue = parseFloat(discount);
      if (discountType === 'percentage') {
        discountAmount = (itemsTotal * discountValue) / 100;
      } else {
        discountAmount = discountValue;
      }
    }
    
    return itemsTotal + cgstAmount + sgstAmount + serviceTaxAmount + packingChargeAmount + deliveryFeeAmount - discountAmount;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Items</Text>
      </View>

      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          <Text style={styles.sectionTitle}>📝 Items</Text>

          {items.map((item, index) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInputContainer}>
                <TextInput
                  style={[styles.input, styles.itemNameInput]}
                  placeholder="Item name"
                  value={item.name}
                  onChangeText={(text) => updateItem(item.id, 'name', text)}
                />
                <TextInput
                  style={[styles.input, styles.itemPriceInput]}
                  placeholder="₹ Price"
                  keyboardType="decimal-pad"
                  value={item.price}
                  onChangeText={(text) => updateItem(item.id, 'price', text)}
                />
              </View>
              {items.length > 1 && (
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removeItem(item.id)}
                >
                  <Text style={styles.removeButtonText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          <TouchableOpacity style={styles.addItemButton} onPress={addItem}>
            <Text style={styles.addItemButtonText}>+ Add Another Item</Text>
          </TouchableOpacity>

          {/* Tax Section */}
          <View style={styles.taxSection}>
            <Text style={styles.sectionTitle}>💰 Additional Charges (Optional)</Text>
            
            <View style={styles.taxRow}>
              <Text style={styles.taxLabel}>CGST</Text>
              <TextInput
                style={[styles.input, styles.taxInput]}
                placeholder="₹ 0"
                keyboardType="decimal-pad"
                value={cgst}
                onChangeText={setCgst}
              />
            </View>

            <View style={styles.taxRow}>
              <Text style={styles.taxLabel}>SGST</Text>
              <TextInput
                style={[styles.input, styles.taxInput]}
                placeholder="₹ 0"
                keyboardType="decimal-pad"
                value={sgst}
                onChangeText={setSgst}
              />
            </View>

            <View style={styles.taxRow}>
              <Text style={styles.taxLabel}>Service Tax</Text>
              <TextInput
                style={[styles.input, styles.taxInput]}
                placeholder="₹ 0"
                keyboardType="decimal-pad"
                value={serviceTax}
                onChangeText={setServiceTax}
              />
            </View>

            <View style={styles.taxRow}>
              <Text style={styles.taxLabel}>Packing Charge</Text>
              <TextInput
                style={[styles.input, styles.taxInput]}
                placeholder="₹ 0"
                keyboardType="decimal-pad"
                value={packingCharge}
                onChangeText={setPackingCharge}
              />
            </View>

            <View style={styles.taxRow}>
              <Text style={styles.taxLabel}>Delivery Fee</Text>
              <TextInput
                style={[styles.input, styles.taxInput]}
                placeholder="₹ 0"
                keyboardType="decimal-pad"
                value={deliveryFee}
                onChangeText={setDeliveryFee}
              />
            </View>

            {/* Discount Section */}
            <View style={styles.discountSection}>
              <Text style={styles.discountLabel}>Discount</Text>
              <View style={styles.discountRow}>
                <TextInput
                  style={[styles.input, styles.discountInput]}
                  placeholder={discountType === 'percentage' ? "% 0" : "₹ 0"}
                  keyboardType="decimal-pad"
                  value={discount}
                  onChangeText={setDiscount}
                />
                <View style={styles.discountTypeContainer}>
                  <TouchableOpacity
                    style={[styles.discountTypeButton, discountType === 'amount' && styles.discountTypeActive]}
                    onPress={() => setDiscountType('amount')}
                  >
                    <Text style={[styles.discountTypeText, discountType === 'amount' && styles.discountTypeTextActive]}>₹</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.discountTypeButton, discountType === 'percentage' && styles.discountTypeActive]}
                    onPress={() => setDiscountType('percentage')}
                  >
                    <Text style={[styles.discountTypeText, discountType === 'percentage' && styles.discountTypeTextActive]}>%</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>

          {/* Total Section */}
          <View style={styles.totalSection}>
            <View style={styles.calculatedTotalRow}>
              <Text style={styles.calculatedLabel}>Calculated Total:</Text>
              <Text style={styles.calculatedAmount}>
                ₹{calculateTotal().toFixed(2)}
              </Text>
            </View>

            <View style={styles.divider} />

            <Text style={styles.totalLabel}>Final Bill Amount (Optional)</Text>
            <TextInput
              style={[styles.input, styles.totalInput]}
              placeholder="₹ Enter total if different"
              keyboardType="decimal-pad"
              value={totalAmount}
              onChangeText={setTotalAmount}
            />
            <Text style={styles.totalHint}>
              Leave empty to use calculated total above
            </Text>
          </View>
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.continueButton}
        onPress={validateAndProceed}
      >
        <Text style={styles.continueButtonText}>Continue →</Text>
      </TouchableOpacity>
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
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    marginTop: 8,
  },
  itemRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'center',
  },
  itemInputContainer: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    color: '#333'
  },
  itemNameInput: {
    flex: 2,
  },
  itemPriceInput: {
    flex: 1,
  },
  removeButton: {
    marginLeft: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FF5252',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  addItemButton: {
    backgroundColor: '#E8F5E9',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#4CAF50',
    borderStyle: 'dashed',
  },
  addItemButtonText: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: '600',
  },
  taxSection: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    elevation: 2,
  },
  taxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  taxLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    width: 80,
  },
  taxInput: {
    flex: 1,
  },
  discountSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  discountLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  discountRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  discountInput: {
    flex: 1,
    marginRight: 12,
  },
  discountTypeContainer: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    overflow: 'hidden',
  },
  discountTypeButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#F5F5F5',
  },
  discountTypeActive: {
    backgroundColor: '#4CAF50',
  },
  discountTypeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  discountTypeTextActive: {
    color: 'white',
  },
  totalSection: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  calculatedTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  calculatedLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  calculatedAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  divider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 12,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  totalInput: {
    marginBottom: 8,
  },
  totalHint: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
  continueButton: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#4CAF50',
    padding: 18,
    alignItems: 'center',
    margin: 20,
    borderRadius: 12,
    elevation: 5,
  },
  continueButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});
