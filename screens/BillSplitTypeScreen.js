import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

export default function BillSplitTypeScreen({ route, navigation }) {
  const { groupId, groupName, splitType } = route.params;

  const handleByReceipt = () => {
    navigation.navigate('CaptureReceipt', { groupId, groupName, splitType });
  };

  const handleByAmount = () => {
    navigation.navigate('AddByAmount', { groupId, groupName, splitType });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Bill</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>How do you want to add?</Text>
        
        <TouchableOpacity 
          style={styles.optionCard}
          onPress={handleByReceipt}
        >
          <Text style={styles.optionIcon}>📷</Text>
          <View style={styles.optionInfo}>
            <Text style={styles.optionTitle}>Add by Receipt</Text>
            <Text style={styles.optionDescription}>
              Scan receipt from camera or gallery
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.optionCard}
          onPress={handleByAmount}
        >
          <Text style={styles.optionIcon}>💰</Text>
          <View style={styles.optionInfo}>
            <Text style={styles.optionTitle}>Add by Amount</Text>
            <Text style={styles.optionDescription}>
              Manually enter amount and items
            </Text>
          </View>
        </TouchableOpacity>
      </View>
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
    marginBottom: 30,
    textAlign: 'center',
  },
  optionCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  optionIcon: {
    fontSize: 48,
    marginRight: 20,
  },
  optionInfo: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  optionDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
});
